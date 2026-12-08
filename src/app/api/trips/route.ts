import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-errors";
import { generateInviteCode, toMinorUnits } from "@/lib/utils";
import {
  estimateTravelMinutes,
  haversineDistanceKm,
  lookupCitySuggestions,
} from "@/lib/trips/route-service";
import { logTripActivity } from "@/lib/trips/trip-service";
import { computeTripFinancials } from "@/lib/finance/engine";

const createTripSchema = z.object({
  name: z.string().trim().min(2, "Trip name is required").max(120),
  origin: z.string().trim().min(2, "Origin is required").max(120),
  destination: z.string().trim().min(2, "Destination is required").max(120),
  startDate: z.string().min(1, "Start date is required"),
  endDate: z.string().min(1, "End date is required"),
  baseCurrency: z.string().trim().min(3).max(5).default("INR"),
  description: z.string().trim().max(1000).optional().nullable(),
  coverImage: z.string().trim().max(500).optional().nullable(),
  budgetMajor: z.number().nonnegative().optional().nullable(),
  initialTravelMode: z
    .enum(["CAR_CAB", "BUS", "TRAIN", "FLIGHT", "BIKE", "WALKING"])
    .default("CAR_CAB"),
});

export async function GET() {
  try {
    const user = await requireUser();

    const memberships = await prisma.tripMember.findMany({
      where: {
        userId: user.id,
        status: { not: "REMOVED" },
      },
      include: {
        trip: {
          include: {
            members: {
              include: {
                user: { select: { id: true, name: true, avatarColor: true } },
              },
            },
            stops: {
              orderBy: { orderIndex: "asc" },
              select: { id: true, locationName: true, orderIndex: true },
            },
            expenses: {
              include: { participants: true },
            },
          },
        },
      },
      orderBy: { trip: { startDate: "desc" } },
    });

    const trips = memberships.map((membership) => {
      const t = membership.trip;
      const financials = computeTripFinancials(
        t.members.map((m) => ({
          id: m.id,
          name: m.user.name,
          role: m.role,
          status: m.status,
          joinedAt: m.joinedAt,
          leftAt: m.leftAt,
        })),
        t.expenses.map((e) => ({
          id: e.id,
          amountMinor: e.amountMinor,
          category: e.category,
          expenseDate: e.expenseDate,
          paidByMemberId: e.paidByMemberId,
          participants: e.participants,
        })),
        { budgetMinor: t.budgetMinor }
      );

      const myBalance = financials.memberBalances.find(
        (b) => b.memberId === membership.id
      );

      return {
        id: t.id,
        name: t.name,
        origin: t.origin,
        destination: t.destination,
        startDate: t.startDate,
        endDate: t.endDate,
        baseCurrency: t.baseCurrency,
        description: t.description,
        coverImage: t.coverImage,
        budgetMinor: t.budgetMinor,
        status: t.status,
        inviteCode: t.inviteCode,
        myRole: membership.role,
        myStatus: membership.status,
        memberCount: t.members.filter((m) => m.status === "ACTIVE").length,
        totalMembers: t.members.length,
        stopCount: t.stops.length,
        stopsPreview: t.stops.map((s) => s.locationName),
        totalTripCostMinor: financials.totalTripCostMinor,
        myNetBalanceMinor: myBalance?.netBalanceMinor ?? 0,
      };
    });

    return NextResponse.json({ trips });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const body = await req.json();
    const data = createTripSchema.parse(body);

    const startDate = new Date(data.startDate);
    const endDate = new Date(data.endDate);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      throw new ApiError(400, "Invalid start or end date.");
    }
    if (endDate < startDate) {
      throw new ApiError(400, "End date cannot be earlier than start date.");
    }

    const currency = data.baseCurrency.toUpperCase();
    const budgetMinor =
      data.budgetMajor !== undefined && data.budgetMajor !== null
        ? toMinorUnits(data.budgetMajor, currency)
        : null;

    let inviteCode = generateInviteCode(data.name);
    const existingCode = await prisma.trip.findUnique({ where: { inviteCode } });
    if (existingCode) {
      inviteCode = generateInviteCode(data.destination);
    }

    const originMeta = lookupCitySuggestions(data.origin);
    const destMeta = lookupCitySuggestions(data.destination);

    const trip = await prisma.$transaction(async (tx) => {
      const created = await tx.trip.create({
        data: {
          name: data.name,
          origin: data.origin,
          destination: data.destination,
          startDate,
          endDate,
          baseCurrency: currency,
          description: data.description ?? null,
          coverImage: data.coverImage || null,
          budgetMinor,
          inviteCode,
          createdById: user.id,
        },
      });

      await tx.tripMember.create({
        data: {
          tripId: created.id,
          userId: user.id,
          role: "ADMIN",
          status: "ACTIVE",
          joinedAt: startDate,
        },
      });

      await tx.tripInvitation.create({
        data: {
          tripId: created.id,
          code: inviteCode,
          invitedById: user.id,
          isActive: true,
        },
      });

      const originStop = await tx.tripStop.create({
        data: {
          tripId: created.id,
          orderIndex: 0,
          locationName: data.origin,
          latitude: originMeta?.lat ?? null,
          longitude: originMeta?.lng ?? null,
          plannedDeparture: startDate,
          suggestedPlaces: originMeta ? JSON.stringify(originMeta.places) : null,
          suggestedFood: originMeta ? JSON.stringify(originMeta.food) : null,
        },
      });

      const destStop = await tx.tripStop.create({
        data: {
          tripId: created.id,
          orderIndex: 1,
          locationName: data.destination,
          latitude: destMeta?.lat ?? null,
          longitude: destMeta?.lng ?? null,
          plannedArrival: endDate,
          suggestedPlaces: destMeta ? JSON.stringify(destMeta.places) : null,
          suggestedFood: destMeta ? JSON.stringify(destMeta.food) : null,
        },
      });

      const distanceKm =
        originMeta && destMeta
          ? haversineDistanceKm(
              originMeta.lat,
              originMeta.lng,
              destMeta.lat,
              destMeta.lng
            )
          : null;

      await tx.routeSegment.create({
        data: {
          tripId: created.id,
          fromStopId: originStop.id,
          toStopId: destStop.id,
          travelMode: data.initialTravelMode,
          distanceKm,
          estimatedMinutes:
            distanceKm !== null
              ? estimateTravelMinutes(distanceKm, data.initialTravelMode)
              : null,
        },
      });

      await logTripActivity(tx, {
        tripId: created.id,
        actorId: user.id,
        action: "TRIP_CREATED",
        summary: `${user.name} created "${created.name}" (${data.origin} → ${data.destination})`,
      });

      return created;
    });

    return NextResponse.json({ trip }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
