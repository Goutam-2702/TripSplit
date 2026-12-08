import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireTripAccess } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-errors";
import { formatMinorCurrency } from "@/lib/utils";
import {
  getHydratedTrip,
  logTripActivity,
  syncTripSettlements,
} from "@/lib/trips/trip-service";

const updateSettlementSchema = z.object({
  settlementId: z.string().min(1),
  status: z.enum(["PENDING", "PAID"]),
  note: z.string().trim().max(300).optional().nullable(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ tripId: string }> }
) {
  try {
    const { tripId } = await context.params;
    await requireTripAccess(tripId);

    await prisma.$transaction(async (tx) => {
      await syncTripSettlements(tx, tripId);
    });

    const settlements = await prisma.settlement.findMany({
      where: { tripId },
      include: {
        fromMember: { include: { user: { select: { id: true, name: true, avatarColor: true } } } },
        toMember: { include: { user: { select: { id: true, name: true, avatarColor: true } } } },
        markedBy: { select: { id: true, name: true } },
      },
    });

    return NextResponse.json({ settlements });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ tripId: string }> }
) {
  try {
    const { tripId } = await context.params;
    const access = await requireTripAccess(tripId);

    const body = await req.json();
    const data = updateSettlementSchema.parse(body);

    const existing = await prisma.settlement.findUnique({
      where: { id: data.settlementId },
      include: {
        fromMember: { include: { user: { select: { name: true } } } },
        toMember: { include: { user: { select: { name: true } } } },
      },
    });

    if (!existing || existing.tripId !== tripId) {
      throw new ApiError(404, "Settlement record not found.");
    }

    const isParticipant =
      existing.fromMemberId === access.member.id ||
      existing.toMemberId === access.member.id;
    if (access.member.role !== "ADMIN" && !isParticipant) {
      throw new ApiError(
        403,
        "Only Trip Admins or involved members can update this settlement status."
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.settlement.update({
        where: { id: existing.id },
        data: {
          status: data.status,
          paidAt: data.status === "PAID" ? new Date() : null,
          markedById: data.status === "PAID" ? access.user.id : null,
          ...(data.note !== undefined ? { note: data.note } : {}),
        },
      });

      await logTripActivity(tx, {
        tripId,
        actorId: access.user.id,
        action: data.status === "PAID" ? "SETTLEMENT_PAID" : "SETTLEMENT_PENDING",
        summary:
          data.status === "PAID"
            ? `${existing.fromMember.user.name} → ${existing.toMember.user.name} (${formatMinorCurrency(existing.amountMinor, access.trip.baseCurrency)}) marked as PAID`
            : `${existing.fromMember.user.name} → ${existing.toMember.user.name} marked as PENDING`,
      });
    });

    const trip = await getHydratedTrip(tripId);
    return NextResponse.json({ trip });
  } catch (error) {
    return handleApiError(error);
  }
}
