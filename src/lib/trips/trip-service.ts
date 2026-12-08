import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/api-errors";
import {
  computeTripFinancials,
  type FinanceMember,
  type LedgerExpenseRecord,
} from "@/lib/finance/engine";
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
 * Synchronizes stored Settlement rows with the deterministic simplified debt plan.
 * Preserves PAID status when the exact (fromMemberId, toMemberId, amountMinor) transfer
 * still exists, and updates/replaces pending transfers when balances change.
 */
export async function syncTripSettlements(
  tx: Prisma.TransactionClient,
  tripId: string
) {
  const members = await tx.tripMember.findMany({
    where: { tripId },
    include: { user: { select: { name: true } } },
  });

  const expenses = await tx.expense.findMany({
    where: { tripId },
    include: { participants: true },
  });

  const financeMembers: FinanceMember[] = members.map((m) => ({
    id: m.id,
    name: m.user.name,
    role: m.role,
    status: m.status,
    joinedAt: m.joinedAt,
    leftAt: m.leftAt,
  }));

  const ledgerExpenses: LedgerExpenseRecord[] = expenses.map((e) => ({
    id: e.id,
    amountMinor: e.amountMinor,
    category: e.category,
    expenseDate: e.expenseDate,
    paidByMemberId: e.paidByMemberId,
    participants: e.participants.map((p) => ({
      memberId: p.memberId,
      shareMinor: p.shareMinor,
    })),
  }));

  const summary = computeTripFinancials(financeMembers, ledgerExpenses);
  const existing = await tx.settlement.findMany({
    where: { tripId },
  });

  const existingMap = new Map<string, (typeof existing)[number]>();
  for (const row of existing) {
    existingMap.set(`${row.fromMemberId}->${row.toMemberId}`, row);
  }

  const keepIds = new Set<string>();

  for (const transfer of summary.simplifiedTransfers) {
    const key = `${transfer.fromMemberId}->${transfer.toMemberId}`;
    const prev = existingMap.get(key);
    if (prev) {
      const amountChanged = prev.amountMinor !== transfer.amountMinor;
      await tx.settlement.update({
        where: { id: prev.id },
        data: {
          amountMinor: transfer.amountMinor,
          status: amountChanged ? "PENDING" : prev.status,
          paidAt: amountChanged ? null : prev.paidAt,
          markedById: amountChanged ? null : prev.markedById,
        },
      });
      keepIds.add(prev.id);
    } else {
      const created = await tx.settlement.create({
        data: {
          tripId,
          fromMemberId: transfer.fromMemberId,
          toMemberId: transfer.toMemberId,
          amountMinor: transfer.amountMinor,
          status: "PENDING",
        },
      });
      keepIds.add(created.id);
    }
  }

  const deleteIds = existing
    .filter((s) => !keepIds.has(s.id))
    .map((s) => s.id);
  if (deleteIds.length > 0) {
    await tx.settlement.deleteMany({
      where: { id: { in: deleteIds } },
    });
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
        select: { id: true, name: true, email: true, avatarUrl: true, avatarColor: true },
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
            include: { user: { select: { id: true, name: true, avatarColor: true } } },
          },
          toMember: {
            include: { user: { select: { id: true, name: true, avatarColor: true } } },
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

  const financeMembers: FinanceMember[] = trip.members.map((m) => ({
    id: m.id,
    name: m.user.name,
    role: m.role,
    status: m.status,
    joinedAt: m.joinedAt,
    leftAt: m.leftAt,
  }));

  const ledgerExpenses: LedgerExpenseRecord[] = trip.expenses.map((e) => ({
    id: e.id,
    amountMinor: e.amountMinor,
    category: e.category,
    expenseDate: e.expenseDate,
    paidByMemberId: e.paidByMemberId,
    participants: e.participants.map((p) => ({
      memberId: p.memberId,
      shareMinor: p.shareMinor,
    })),
  }));

  const financials = computeTripFinancials(financeMembers, ledgerExpenses, {
    budgetMinor: trip.budgetMinor,
  });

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
