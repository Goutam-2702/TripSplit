import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireTripAccess } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-errors";
import {
  bumpTripVersion,
  getHydratedTrip,
  logTripActivity,
} from "@/lib/trips/trip-service";

const updateMemberSchema = z.object({
  role: z.enum(["ADMIN", "MEMBER"]).optional(),
  status: z.enum(["ACTIVE", "LEFT", "REMOVED"]).optional(),
  joinedAt: z.string().optional(),
  leftAt: z.string().nullable().optional(),
  expectedVersion: z.number().int().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ tripId: string; memberId: string }> }
) {
  try {
    const { tripId, memberId } = await context.params;
    const access = await requireTripAccess(tripId, { requireActiveTrip: true });

    const body = await req.json();
    const data = updateMemberSchema.parse(body);

    const target = await prisma.tripMember.findUnique({
      where: { id: memberId },
      include: { user: { select: { id: true, name: true } } },
    });

    if (!target || target.tripId !== tripId) {
      throw new ApiError(404, "Member not found on this trip.");
    }

    const isSelf = target.userId === access.user.id;
    const isAdmin = access.member.role === "ADMIN";

    // Non-admins may only mark themselves as LEFT
    if (!isAdmin) {
      const onlyLeavingSelf =
        isSelf &&
        data.status === "LEFT" &&
        data.role === undefined &&
        data.joinedAt === undefined;
      if (!onlyLeavingSelf) {
        throw new ApiError(
          403,
          "Only a Trip Admin can update member roles, timelines, or remove members."
        );
      }
    }

    // Prevent removing or demoting the last active Admin
    if (
      target.role === "ADMIN" &&
      ((data.role && data.role !== "ADMIN") ||
        (data.status && data.status !== "ACTIVE"))
    ) {
      const activeAdmins = await prisma.tripMember.count({
        where: {
          tripId,
          role: "ADMIN",
          status: "ACTIVE",
          id: { not: target.id },
        },
      });
      if (activeAdmins === 0) {
        throw new ApiError(
          400,
          "Cannot remove or demote the only active Trip Admin. Promote another member first."
        );
      }
    }

    const joinedAt = data.joinedAt ? new Date(data.joinedAt) : undefined;
    if (joinedAt && Number.isNaN(joinedAt.getTime())) {
      throw new ApiError(400, "Invalid join timestamp.");
    }

    let leftAt: Date | null | undefined = undefined;
    if (data.leftAt !== undefined) {
      if (data.leftAt === null) {
        leftAt = null;
      } else {
        const parsed = new Date(data.leftAt);
        if (Number.isNaN(parsed.getTime())) {
          throw new ApiError(400, "Invalid departure timestamp.");
        }
        leftAt = parsed;
      }
    } else if (data.status === "LEFT" && !target.leftAt) {
      leftAt = new Date();
    } else if (data.status === "ACTIVE") {
      leftAt = null;
    }

    await prisma.$transaction(async (tx) => {
      await bumpTripVersion(tx, tripId, data.expectedVersion);

      await tx.tripMember.update({
        where: { id: memberId },
        data: {
          ...(data.role !== undefined ? { role: data.role } : {}),
          ...(data.status !== undefined ? { status: data.status } : {}),
          ...(joinedAt !== undefined ? { joinedAt } : {}),
          ...(leftAt !== undefined ? { leftAt } : {}),
        },
      });

      let summary = `${access.user.name} updated ${target.user.name}'s membership`;
      if (data.status === "LEFT") {
        summary = `${target.user.name} was marked as left/inactive`;
      } else if (data.status === "REMOVED") {
        summary = `${access.user.name} removed ${target.user.name} from the trip`;
      } else if (data.status === "ACTIVE" && target.status !== "ACTIVE") {
        summary = `${access.user.name} reactivated ${target.user.name}`;
      } else if (data.role) {
        summary = `${access.user.name} changed ${target.user.name}'s role to ${data.role}`;
      }

      await logTripActivity(tx, {
        tripId,
        actorId: access.user.id,
        action: data.status === "LEFT" ? "MEMBER_LEFT" : "MEMBER_UPDATED",
        summary,
      });
    });

    const trip = await getHydratedTrip(tripId);
    return NextResponse.json({ trip });
  } catch (error) {
    return handleApiError(error);
  }
}
