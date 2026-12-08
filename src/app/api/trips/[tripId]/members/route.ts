import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireTripAccess } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-errors";
import { generateInviteCode } from "@/lib/utils";
import { logTripActivity } from "@/lib/trips/trip-service";

const memberActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("invite_email"),
    email: z.string().trim().email().toLowerCase(),
    role: z.enum(["ADMIN", "MEMBER"]).default("MEMBER"),
    joinedAt: z.string().optional(),
  }),
  z.object({
    action: z.literal("create_link"),
    maxUses: z.number().int().positive().optional().nullable(),
    expiresInDays: z.number().int().positive().optional().nullable(),
  }),
]);

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ tripId: string }> }
) {
  try {
    const { tripId } = await context.params;
    await requireTripAccess(tripId);

    const [members, invitations] = await Promise.all([
      prisma.tripMember.findMany({
        where: { tripId },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              avatarUrl: true,
              avatarColor: true,
            },
          },
        },
        orderBy: { joinedAt: "asc" },
      }),
      prisma.tripInvitation.findMany({
        where: { tripId, isActive: true },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return NextResponse.json({ members, invitations });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ tripId: string }> }
) {
  try {
    const { tripId } = await context.params;
    const access = await requireTripAccess(tripId, {
      requireAdmin: true,
      requireActiveTrip: true,
    });

    const body = await req.json();
    const data = memberActionSchema.parse(body);

    if (data.action === "create_link") {
      const code = generateInviteCode("JOIN");
      const expiresAt = data.expiresInDays
        ? new Date(Date.now() + data.expiresInDays * 86400_000)
        : null;

      const invitation = await prisma.tripInvitation.create({
        data: {
          tripId,
          code,
          invitedById: access.user.id,
          maxUses: data.maxUses ?? null,
          expiresAt,
        },
      });

      return NextResponse.json({ invitation }, { status: 201 });
    }

    // invite_email: if user already exists, add them directly or reactivate; also record invitation
    const targetUser = await prisma.user.findUnique({
      where: { email: data.email },
      select: { id: true, name: true, email: true },
    });

    if (!targetUser) {
      const code = generateInviteCode("INV");
      const invitation = await prisma.tripInvitation.create({
        data: {
          tripId,
          code,
          invitedEmail: data.email,
          invitedById: access.user.id,
          maxUses: 1,
        },
      });
      return NextResponse.json(
        {
          invited: true,
          pendingSignup: true,
          invitation,
          message: `No existing user for ${data.email}. Created a dedicated invite code (${code}) to share with them.`,
        },
        { status: 201 }
      );
    }

    const joinedAt = data.joinedAt ? new Date(data.joinedAt) : new Date();
    if (Number.isNaN(joinedAt.getTime())) {
      throw new ApiError(400, "Invalid join date.");
    }

    const member = await prisma.$transaction(async (tx) => {
      const existing = await tx.tripMember.findUnique({
        where: { tripId_userId: { tripId, userId: targetUser.id } },
      });

      if (existing && existing.status === "ACTIVE") {
        throw new ApiError(409, `${targetUser.name} is already an active member.`);
      }

      const saved = existing
        ? await tx.tripMember.update({
            where: { id: existing.id },
            data: {
              role: data.role,
              status: "ACTIVE",
              joinedAt,
              leftAt: null,
            },
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  avatarUrl: true,
                  avatarColor: true,
                },
              },
            },
          })
        : await tx.tripMember.create({
            data: {
              tripId,
              userId: targetUser.id,
              role: data.role,
              status: "ACTIVE",
              joinedAt,
            },
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  avatarUrl: true,
                  avatarColor: true,
                },
              },
            },
          });

      await logTripActivity(tx, {
        tripId,
        actorId: access.user.id,
        action: "MEMBER_ADDED",
        summary: `${access.user.name} added ${targetUser.name} to the trip`,
      });

      return saved;
    });

    return NextResponse.json({ member }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
