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

const addStopSchema = z.object({
  locationName: z.string().trim().min(2, "Location name is required").max(120),
  address: z.string().trim().max(250).optional().nullable(),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  plannedArrival: z.string().optional().nullable(),
  plannedDeparture: z.string().optional().nullable(),
  durationMinutes: z.number().int().nonnegative().optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  insertAtIndex: z.number().int().min(0).optional(),
  expectedVersion: z.number().int().optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ tripId: string }> }
) {
  try {
    const { tripId } = await context.params;
    const access = await requireTripAccess(tripId, {
      requireActiveMember: true,
      requireActiveTrip: true,
    });

    const body = await req.json();
    const data = addStopSchema.parse(body);

    const parsedArrival = data.plannedArrival
      ? new Date(data.plannedArrival)
      : null;
    const parsedDeparture = data.plannedDeparture
      ? new Date(data.plannedDeparture)
      : null;

    if (parsedArrival && Number.isNaN(parsedArrival.getTime())) {
      throw new ApiError(400, "Invalid planned arrival date/time.");
    }
    if (parsedDeparture && Number.isNaN(parsedDeparture.getTime())) {
      throw new ApiError(400, "Invalid planned departure date/time.");
    }

    const suggestions = lookupCitySuggestions(data.locationName);
    const latitude = data.latitude ?? suggestions?.lat ?? null;
    const longitude = data.longitude ?? suggestions?.lng ?? null;

    await prisma.$transaction(async (tx) => {
      await bumpTripVersion(tx, tripId, data.expectedVersion);

      const existingStops = await tx.tripStop.findMany({
        where: { tripId },
        orderBy: { orderIndex: "asc" },
      });

      const insertIndex =
        data.insertAtIndex !== undefined
          ? Math.min(Math.max(0, data.insertAtIndex), existingStops.length)
          : existingStops.length;

      // Shift stops at or after insertIndex
      for (let i = existingStops.length - 1; i >= insertIndex; i--) {
        await tx.tripStop.update({
          where: { id: existingStops[i].id },
          data: { orderIndex: i + 1 },
        });
      }

      const createdStop = await tx.tripStop.create({
        data: {
          tripId,
          orderIndex: insertIndex,
          locationName: data.locationName,
          address: data.address ?? null,
          latitude,
          longitude,
          plannedArrival: parsedArrival,
          plannedDeparture: parsedDeparture,
          durationMinutes: data.durationMinutes ?? null,
          notes: data.notes ?? null,
          suggestedPlaces: suggestions
            ? JSON.stringify(suggestions.places)
            : null,
          suggestedFood: suggestions
            ? JSON.stringify(suggestions.food)
            : null,
        },
      });

      await reconcileRouteSegments(tx, tripId);

      await logTripActivity(tx, {
        tripId,
        actorId: access.user.id,
        action: "STOP_ADDED",
        summary: `${access.user.name} added stop "${createdStop.locationName}" at position #${insertIndex + 1}`,
      });
    });

    const trip = await getHydratedTrip(tripId);
    return NextResponse.json({ trip }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
