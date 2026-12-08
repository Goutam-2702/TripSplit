import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireTripAccess } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-errors";
import { toMinorUnits } from "@/lib/utils";
import {
  bumpTripVersion,
  getHydratedTrip,
  logTripActivity,
} from "@/lib/trips/trip-service";

const updateTripSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  origin: z.string().trim().min(2).max(120).optional(),
  destination: z.string().trim().min(2).max(120).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  baseCurrency: z.string().trim().min(3).max(5).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  coverImage: z.string().trim().max(500).nullable().optional(),
  budgetMajor: z.number().nonnegative().nullable().optional(),
  expectedVersion: z.number().int().optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ tripId: string }> }
) {
  try {
    const { tripId } = await context.params;
    const access = await requireTripAccess(tripId);

    const sinceVersionRaw = req.nextUrl.searchParams.get("sinceVersion");
    if (sinceVersionRaw) {
      const sinceVersion = Number.parseInt(sinceVersionRaw, 10);
      if (Number.isFinite(sinceVersion) && access.trip.version === sinceVersion) {
        return NextResponse.json({
          unchanged: true,
          version: access.trip.version,
        });
      }
    }

    const trip = await getHydratedTrip(tripId);
    if (!trip) {
      throw new ApiError(404, "Trip not found.");
    }
    return NextResponse.json({
      trip,
      currentMember: access.member,
    });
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
    const access = await requireTripAccess(tripId, {
      requireAdmin: true,
      requireActiveTrip: true,
    });

    const body = await req.json();
    const data = updateTripSchema.parse(body);

    const startDate = data.startDate ? new Date(data.startDate) : undefined;
    const endDate = data.endDate ? new Date(data.endDate) : undefined;
    if (startDate && Number.isNaN(startDate.getTime())) {
      throw new ApiError(400, "Invalid start date.");
    }
    if (endDate && Number.isNaN(endDate.getTime())) {
      throw new ApiError(400, "Invalid end date.");
    }

    const currency = (data.baseCurrency ?? access.trip.baseCurrency).toUpperCase();
    const budgetMinor =
      data.budgetMajor === undefined
        ? undefined
        : data.budgetMajor === null
          ? null
          : toMinorUnits(data.budgetMajor, currency);

    await prisma.$transaction(async (tx) => {
      await bumpTripVersion(tx, tripId, data.expectedVersion);

      await tx.trip.update({
        where: { id: tripId },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.origin !== undefined ? { origin: data.origin } : {}),
          ...(data.destination !== undefined ? { destination: data.destination } : {}),
          ...(startDate ? { startDate } : {}),
          ...(endDate ? { endDate } : {}),
          ...(data.baseCurrency !== undefined ? { baseCurrency: currency } : {}),
          ...(data.description !== undefined ? { description: data.description } : {}),
          ...(data.coverImage !== undefined ? { coverImage: data.coverImage } : {}),
          ...(budgetMinor !== undefined ? { budgetMinor } : {}),
        },
      });

      await logTripActivity(tx, {
        tripId,
        actorId: access.user.id,
        action: "TRIP_UPDATED",
        summary: `${access.user.name} updated trip settings`,
      });
    });

    const trip = await getHydratedTrip(tripId);
    return NextResponse.json({ trip });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ tripId: string }> }
) {
  try {
    const { tripId } = await context.params;
    await requireTripAccess(tripId, { requireAdmin: true });
    await prisma.trip.delete({ where: { id: tripId } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
