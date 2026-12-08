import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-errors";
import { logTripActivity } from "@/lib/trips/trip-service";

const joinSchema = z.object({
  inviteCode: z.string().trim().min(3, "Invite code is required").toUpperCase(),
  joinedAt: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const body = await req.json();
    const data = joinSchema.parse(body);

    const invitation = await prisma.tripInvitation.findUnique({
      where: { code: data.inviteCode },
      include: { trip: true },
    });

    const trip =
      invitation?.trip ??
      (await prisma.trip.findUnique({
        where: { inviteCode: data.inviteCode },
      }));

    if (!trip) {
      throw new ApiError(
        404,
        "Invalid invite code. Please check the link or code and try again.",
        "INVALID_INVITE_CODE"
      );
    }

    if (invitation && !invitation.isActive) {
      throw new ApiError(400, "This invitation link has been deactivated.");
    }
    if (invitation?.expiresAt && invitation.expiresAt < new Date()) {
      throw new ApiError(400, "This invitation link has expired.");
    }
    if (
      invitation?.maxUses !== null &&
      invitation?.maxUses !== undefined &&
      invitation.usedCount >= invitation.maxUses
    ) {
      throw new ApiError(400, "This invitation link has reached its maximum uses.");
    }

    if (trip.status === "CLOSED") {
      throw new ApiError(400, "Cannot join a closed trip.");
    }

    const joinTime = data.joinedAt ? new Date(data.joinedAt) : new Date();
    if (Number.isNaN(joinTime.getTime())) {
      throw new ApiError(400, "Invalid join timestamp.");
    }

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.tripMember.findUnique({
        where: {
          tripId_userId: {
            tripId: trip.id,
            userId: user.id,
          },
        },
      });

      if (existing) {
        if (existing.status === "REMOVED") {
          throw new ApiError(
            403,
            "You were removed from this trip by the Admin."
          );
        }
        if (existing.status === "ACTIVE") {
          return { trip, member: existing, alreadyMember: true };
        }
        // Re-joining after having left earlier
        const rejoined = await tx.tripMember.update({
          where: { id: existing.id },
          data: {
            status: "ACTIVE",
            leftAt: null,
            joinedAt: joinTime,
          },
        });
        await logTripActivity(tx, {
          tripId: trip.id,
          actorId: user.id,
          action: "MEMBER_REJOINED",
          summary: `${user.name} rejoined the trip`,
        });
        return { trip, member: rejoined, alreadyMember: false };
      }

      const member = await tx.tripMember.create({
        data: {
          tripId: trip.id,
          userId: user.id,
          role: "MEMBER",
          status: "ACTIVE",
          joinedAt: joinTime,
        },
      });

      if (invitation) {
        await tx.tripInvitation.update({
          where: { id: invitation.id },
          data: { usedCount: { increment: 1 } },
        });
      }

      await logTripActivity(tx, {
        tripId: trip.id,
        actorId: user.id,
        action: "MEMBER_JOINED",
        summary: `${user.name} joined the trip via invite code ${data.inviteCode}`,
      });

      return { trip, member, alreadyMember: false };
    });

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
