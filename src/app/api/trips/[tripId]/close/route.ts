import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireTripAccess } from "@/lib/auth";
import { handleApiError } from "@/lib/api-errors";
import {
  bumpTripVersion,
  getHydratedTrip,
  logTripActivity,
  syncTripSettlements,
} from "@/lib/trips/trip-service";

const closeSchema = z.object({
  action: z.enum(["close", "reopen"]).default("close"),
  expectedVersion: z.number().int().optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ tripId: string }> }
) {
  try {
    const { tripId } = await context.params;
    const access = await requireTripAccess(tripId, { requireAdmin: true });
    const body = await req.json().catch(() => ({}));
    const data = closeSchema.parse(body);

    await prisma.$transaction(async (tx) => {
      await bumpTripVersion(tx, tripId, data.expectedVersion);

      if (data.action === "close") {
        await tx.trip.update({
          where: { id: tripId },
          data: {
            status: "CLOSED",
            closedAt: new Date(),
          },
        });
        await syncTripSettlements(tx, tripId);
        await logTripActivity(tx, {
          tripId,
          actorId: access.user.id,
          action: "TRIP_CLOSED",
          summary: `${access.user.name} closed the trip and finalized the settlement plan`,
        });
      } else {
        await tx.trip.update({
          where: { id: tripId },
          data: {
            status: "ACTIVE",
            closedAt: null,
          },
        });
        await logTripActivity(tx, {
          tripId,
          actorId: access.user.id,
          action: "TRIP_REOPENED",
          summary: `${access.user.name} reopened the trip for edits`,
        });
      }
    });

    const trip = await getHydratedTrip(tripId);
    return NextResponse.json({ trip });
  } catch (error) {
    return handleApiError(error);
  }
}
