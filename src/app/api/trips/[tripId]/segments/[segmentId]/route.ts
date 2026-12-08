import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireTripAccess } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-errors";
import { estimateTravelMinutes } from "@/lib/trips/route-service";
import {
  bumpTripVersion,
  getHydratedTrip,
  logTripActivity,
} from "@/lib/trips/trip-service";

const updateSegmentSchema = z.object({
  travelMode: z
    .enum(["CAR_CAB", "BUS", "TRAIN", "FLIGHT", "BIKE", "WALKING"])
    .optional(),
  estimatedMinutes: z.number().int().nonnegative().nullable().optional(),
  distanceKm: z.number().nonnegative().nullable().optional(),
  notes: z.string().trim().max(400).nullable().optional(),
  expectedVersion: z.number().int().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ tripId: string; segmentId: string }> }
) {
  try {
    const { tripId, segmentId } = await context.params;
    const access = await requireTripAccess(tripId, {
      requireActiveMember: true,
      requireActiveTrip: true,
    });

    const body = await req.json();
    const data = updateSegmentSchema.parse(body);

    const existing = await prisma.routeSegment.findUnique({
      where: { id: segmentId },
      include: {
        fromStop: { select: { locationName: true } },
        toStop: { select: { locationName: true } },
      },
    });

    if (!existing || existing.tripId !== tripId) {
      throw new ApiError(404, "Route segment not found on this trip.");
    }

    const nextMode = data.travelMode ?? existing.travelMode;
    const nextDistance =
      data.distanceKm !== undefined ? data.distanceKm : existing.distanceKm;
    const nextMinutes =
      data.estimatedMinutes !== undefined
        ? data.estimatedMinutes
        : data.travelMode && nextDistance !== null
          ? estimateTravelMinutes(nextDistance, nextMode)
          : existing.estimatedMinutes;

    await prisma.$transaction(async (tx) => {
      await bumpTripVersion(tx, tripId, data.expectedVersion);

      await tx.routeSegment.update({
        where: { id: segmentId },
        data: {
          travelMode: nextMode,
          estimatedMinutes: nextMinutes,
          distanceKm: nextDistance,
          ...(data.notes !== undefined ? { notes: data.notes } : {}),
        },
      });

      await logTripActivity(tx, {
        tripId,
        actorId: access.user.id,
        action: "SEGMENT_UPDATED",
        summary: `${access.user.name} set ${existing.fromStop.locationName} → ${existing.toStop.locationName} travel mode to ${nextMode.replace("_", "/")}`,
      });
    });

    const trip = await getHydratedTrip(tripId);
    return NextResponse.json({ trip });
  } catch (error) {
    return handleApiError(error);
  }
}
