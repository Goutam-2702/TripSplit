import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireTripAccess } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-errors";
import {
  lookupCitySuggestions,
  reconcileRouteSegments,
} from "@/lib/trips/route-service";
import {
  bumpTripVersion,
  getHydratedTrip,
  logTripActivity,
} from "@/lib/trips/trip-service";

const updateStopSchema = z.object({
  locationName: z.string().trim().min(2).max(120).optional(),
  address: z.string().trim().max(250).nullable().optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  plannedArrival: z.string().nullable().optional(),
  plannedDeparture: z.string().nullable().optional(),
  durationMinutes: z.number().int().nonnegative().nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  expectedVersion: z.number().int().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ tripId: string; stopId: string }> }
) {
  try {
    const { tripId, stopId } = await context.params;
    const access = await requireTripAccess(tripId, {
      requireActiveMember: true,
      requireActiveTrip: true,
    });

    const body = await req.json();
    const data = updateStopSchema.parse(body);

    const existing = await prisma.tripStop.findUnique({ where: { id: stopId } });
    if (!existing || existing.tripId !== tripId) {
      throw new ApiError(404, "Stop not found on this trip.");
    }

    const parsedArrival =
      data.plannedArrival === undefined
        ? undefined
        : data.plannedArrival === null || data.plannedArrival === ""
          ? null
          : new Date(data.plannedArrival);
    const parsedDeparture =
      data.plannedDeparture === undefined
        ? undefined
        : data.plannedDeparture === null || data.plannedDeparture === ""
          ? null
          : new Date(data.plannedDeparture);

    if (parsedArrival && Number.isNaN(parsedArrival.getTime())) {
      throw new ApiError(400, "Invalid planned arrival date.");
    }
    if (parsedDeparture && Number.isNaN(parsedDeparture.getTime())) {
      throw new ApiError(400, "Invalid planned departure date.");
    }

    const suggestions = data.locationName
      ? lookupCitySuggestions(data.locationName)
      : null;

    await prisma.$transaction(async (tx) => {
      await bumpTripVersion(tx, tripId, data.expectedVersion);

      await tx.tripStop.update({
        where: { id: stopId },
        data: {
          ...(data.locationName !== undefined
            ? {
                locationName: data.locationName,
                ...(suggestions && data.latitude === undefined
                  ? { latitude: suggestions.lat, longitude: suggestions.lng }
                  : {}),
                ...(suggestions
                  ? {
                      suggestedPlaces: JSON.stringify(suggestions.places),
                      suggestedFood: JSON.stringify(suggestions.food),
                    }
                  : {}),
              }
            : {}),
          ...(data.address !== undefined ? { address: data.address } : {}),
          ...(data.latitude !== undefined ? { latitude: data.latitude } : {}),
          ...(data.longitude !== undefined ? { longitude: data.longitude } : {}),
          ...(parsedArrival !== undefined
            ? { plannedArrival: parsedArrival }
            : {}),
          ...(parsedDeparture !== undefined
            ? { plannedDeparture: parsedDeparture }
            : {}),
          ...(data.durationMinutes !== undefined
            ? { durationMinutes: data.durationMinutes }
            : {}),
          ...(data.notes !== undefined ? { notes: data.notes } : {}),
        },
      });

      await logTripActivity(tx, {
        tripId,
        actorId: access.user.id,
        action: "STOP_UPDATED",
        summary: `${access.user.name} updated stop "${data.locationName ?? existing.locationName}"`,
      });
    });

    const trip = await getHydratedTrip(tripId);
    return NextResponse.json({ trip });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ tripId: string; stopId: string }> }
) {
  try {
    const { tripId, stopId } = await context.params;
    const access = await requireTripAccess(tripId, {
      requireActiveMember: true,
      requireActiveTrip: true,
    });

    const expectedVersionParam = req.nextUrl.searchParams.get("expectedVersion");
    const expectedVersion = expectedVersionParam
      ? Number.parseInt(expectedVersionParam, 10)
      : undefined;

    const existing = await prisma.tripStop.findUnique({ where: { id: stopId } });
    if (!existing || existing.tripId !== tripId) {
      throw new ApiError(404, "Stop not found on this trip.");
    }

    const totalStops = await prisma.tripStop.count({ where: { tripId } });
    if (totalStops <= 2) {
      throw new ApiError(
        400,
        "A trip route must have at least an origin and a destination stop."
      );
    }

    await prisma.$transaction(async (tx) => {
      await bumpTripVersion(tx, tripId, expectedVersion);

      await tx.tripStop.delete({ where: { id: stopId } });
      await reconcileRouteSegments(tx, tripId);

      await logTripActivity(tx, {
        tripId,
        actorId: access.user.id,
        action: "STOP_DELETED",
        summary: `${access.user.name} removed stop "${existing.locationName}" from the route`,
      });
    });

    const trip = await getHydratedTrip(tripId);
    return NextResponse.json({ trip });
  } catch (error) {
    return handleApiError(error);
  }
}
