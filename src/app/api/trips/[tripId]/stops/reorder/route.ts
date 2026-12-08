import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireTripAccess } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-errors";
import { reconcileRouteSegments } from "@/lib/trips/route-service";
import {
  bumpTripVersion,
  getHydratedTrip,
  logTripActivity,
} from "@/lib/trips/trip-service";

const reorderSchema = z.object({
  orderedStopIds: z.array(z.string().min(1)).min(1),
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
    const data = reorderSchema.parse(body);

    await prisma.$transaction(async (tx) => {
      await bumpTripVersion(tx, tripId, data.expectedVersion);

      const existingStops = await tx.tripStop.findMany({
        where: { tripId },
        select: { id: true },
      });

      const existingIds = new Set(existingStops.map((s) => s.id));
      const uniqueInput = Array.from(new Set(data.orderedStopIds));

      if (
        uniqueInput.length !== existingStops.length ||
        uniqueInput.some((id) => !existingIds.has(id))
      ) {
        throw new ApiError(
          400,
          "Stop list is out of sync with the trip. Refresh and try reordering again."
        );
      }

      await reconcileRouteSegments(tx, tripId, uniqueInput);

      await logTripActivity(tx, {
        tripId,
        actorId: access.user.id,
        action: "ROUTE_REORDERED",
        summary: `${access.user.name} reordered the trip route`,
      });
    });

    const trip = await getHydratedTrip(tripId);
    return NextResponse.json({ trip });
  } catch (error) {
    return handleApiError(error);
  }
}
