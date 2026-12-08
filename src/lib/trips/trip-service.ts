import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/api-errors";
import { buildTripFinancialsFromRecords } from "@/lib/finance/engine";
import type { Prisma } from "@prisma/client";

/**
 * Optimistic concurrency check: updates trip.version atomically.
 * Throws 409 Conflict if another collaborator modified the trip concurrently.
 */
export async function bumpTripVersion(
  tx: Prisma.TransactionClient,
  tripId: string,
  expectedVersion?: number
): Promise<number> {
  if (expectedVersion !== undefined) {
    const result = await tx.trip.updateMany({
      where: {
        id: tripId,
        version: expectedVersion,
      },
      data: {
        version: { increment: 1 },
      },
    });
    if (result.count === 0) {
      throw new ApiError(
        409,
        "Trip was updated by another member. Refreshing latest data before saving prevents overwriting their changes.",
        "VERSION_CONFLICT"
      );
    }
    return expectedVersion + 1;
  }

  const updated = await tx.trip.update({
    where: { id: tripId },
    data: { version: { increment: 1 } },
    select: { version: true },
  });
  return updated.version;
}

/**
 * Synchronizes stored Settlement rows with the deterministic simplified debt plan
 * using batched parallel database operations inside the active transaction.
 */
export async function syncTripSettlements(
  tx: Prisma.TransactionClient,
  tripId: string
) {
  const [members, expenses, existing] = await Promise.all([
    tx.tripMember.findMany({
      where: { tripId },
      select: {
        id: true,
        role: true,
        status: true,
        joinedAt: true,
        leftAt: true,
        user: { select: { name: true } },
      },
    }),
    tx.expense.findMany({
      where: { tripId },
      select: {
        id: true,
        amountMinor: true,
        category: true,
        expenseDate: true,
        paidByMemberId: true,
        participants: { select: { memberId: true, shareMinor: true } },
      },
    }),
    tx.settlement.findMany({
      where: { tripId },
    }),
  ]);

  const summary = buildTripFinancialsFromRecords(members, expenses);
  const existingMap = new Map(
    existing.map((row) => [`${row.fromMemberId}->${row.toMemberId}`, row])
  );

  const keepIds = new Set<string>();
  const ops: Promise<unknown>[] = [];
  const toCreate: Prisma.SettlementCreateManyInput[] = [];

  for (const transfer of summary.simplifiedTransfers) {
    const key = `${transfer.fromMemberId}->${transfer.toMemberId}`;
    const prev = existingMap.get(key);
    if (prev) {
      keepIds.add(prev.id);
      const amountChanged = prev.amountMinor !== transfer.amountMinor;
      if (amountChanged) {
        ops.push(
          tx.settlement.update({
            where: { id: prev.id },
            data: {
              amountMinor: transfer.amountMinor,
              status: "PENDING",
              paidAt: null,
              markedById: null,
            },
          })
        );
      }
    } else {
      toCreate.push({
        tripId,
        fromMemberId: transfer.fromMemberId,
        toMemberId: transfer.toMemberId,
        amountMinor: transfer.amountMinor,
        status: "PENDING",
      });
    }
  }

  if (toCreate.length > 0) {
    ops.push(tx.settlement.createMany({ data: toCreate }));
  }

  const deleteIds = existing
    .filter((s) => !keepIds.has(s.id))
    .map((s) => s.id);
  if (deleteIds.length > 0) {
    ops.push(
      tx.settlement.deleteMany({
        where: { id: { in: deleteIds } },
      })
    );
  }

  if (ops.length > 0) {
    await Promise.all(ops);
  }
}

export async function logTripActivity(
  tx: Prisma.TransactionClient,
  params: {
    tripId: string;
    actorId?: string | null;
    action: string;
    summary: string;
    metadata?: Record<string, unknown>;
  }
) {
  await tx.activityLog.create({
    data: {
      tripId: params.tripId,
      actorId: params.actorId ?? null,
      action: params.action,
      summary: params.summary,
      metadata: params.metadata ? JSON.stringify(params.metadata) : null,
    },
  });
}

/**
 * Fetches full hydrated trip payload including members, ordered stops, segments,
 * expenses, computed deterministic financials, settlements, and activity logs.
 */
export async function getHydratedTrip(tripId: string) {
  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    include: {
      createdBy: {
        select: {
          id: true,
          name: true,
          email: true,
          avatarUrl: true,
          avatarColor: true,
        },
      },
      members: {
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
      },
      stops: {
        orderBy: { orderIndex: "asc" },
      },
      segments: true,
      expenses: {
        include: {
          paidBy: {
            include: {
              user: { select: { id: true, name: true, avatarColor: true } },
            },
          },
          participants: {
            include: {
              member: {
                include: {
                  user: { select: { id: true, name: true, avatarColor: true } },
                },
              },
            },
          },
        },
        orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
      },
      settlements: {
        include: {
          fromMember: {
            include: {
              user: { select: { id: true, name: true, avatarColor: true } },
            },
          },
          toMember: {
            include: {
              user: { select: { id: true, name: true, avatarColor: true } },
            },
          },
          markedBy: { select: { id: true, name: true } },
        },
      },
      activityLogs: {
        include: {
          actor: { select: { id: true, name: true, avatarColor: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 40,
      },
    },
  });

  if (!trip) return null;

  const financials = buildTripFinancialsFromRecords(
    trip.members,
    trip.expenses,
    { budgetMinor: trip.budgetMinor }
  );

  // Order segments to align with ordered stops
  const segmentByFrom = new Map(trip.segments.map((s) => [s.fromStopId, s]));
  const orderedSegments = trip.stops
    .slice(0, -1)
    .map((stop) => segmentByFrom.get(stop.id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  return {
    ...trip,
    segments: orderedSegments,
    financials,
  };
}
