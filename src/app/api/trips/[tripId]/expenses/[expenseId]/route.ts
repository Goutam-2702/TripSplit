import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireTripAccess } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-errors";
import {
  FinanceValidationError,
  validateAndComputeExpenseShares,
  type FinanceMember,
} from "@/lib/finance/engine";
import { formatMinorCurrency, toMinorUnits } from "@/lib/utils";
import { isSafeReceiptUrl } from "@/lib/validation";
import {
  bumpTripVersion,
  getHydratedTrip,
  logTripActivity,
  syncTripSettlements,
} from "@/lib/trips/trip-service";

const updateExpenseSchema = z.object({
  title: z.string().trim().min(2).max(140).optional(),
  amountMajor: z.number().positive().optional(),
  amountMinor: z.number().int().positive().optional(),
  category: z
    .enum(["STAY", "FOOD", "TRANSPORT", "ACTIVITIES", "SHOPPING", "OTHER"])
    .optional(),
  expenseDate: z.string().optional(),
  paidByMemberId: z.string().min(1).optional(),
  splitType: z.enum(["EQUAL", "EXACT"]).optional(),
  isFixedPrepaid: z.boolean().optional(),
  description: z.string().trim().max(500).nullable().optional(),
  receiptUrl: z
    .string()
    .max(2_200_000)
    .refine((v) => isSafeReceiptUrl(v), "Invalid receipt URL or image format")
    .nullable()
    .optional(),
  participants: z
    .array(
      z.object({
        memberId: z.string().min(1),
        shareMajor: z.number().nonnegative().optional(),
        shareMinor: z.number().int().nonnegative().optional(),
        explicitInclude: z.boolean().optional(),
      })
    )
    .min(1)
    .optional(),
  expectedExpenseVersion: z.number().int().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ tripId: string; expenseId: string }> }
) {
  try {
    const { tripId, expenseId } = await context.params;
    const access = await requireTripAccess(tripId, {
      requireActiveMember: true,
      requireActiveTrip: true,
    });

    const existing = await prisma.expense.findUnique({
      where: { id: expenseId },
      include: { participants: true },
    });

    if (!existing || existing.tripId !== tripId) {
      throw new ApiError(404, "Expense not found on this trip.");
    }

    if (
      access.member.role !== "ADMIN" &&
      existing.createdById !== access.user.id
    ) {
      throw new ApiError(
        403,
        "Only a Trip Admin or the user who created this expense can edit it."
      );
    }

    const body = await req.json();
    const data = updateExpenseSchema.parse(body);

    const currency = access.trip.baseCurrency;
    const nextAmountMinor =
      data.amountMinor ??
      (data.amountMajor !== undefined
        ? toMinorUnits(data.amountMajor, currency)
        : existing.amountMinor);

    const nextDate = data.expenseDate
      ? new Date(data.expenseDate)
      : existing.expenseDate;
    if (Number.isNaN(nextDate.getTime())) {
      throw new ApiError(400, "Invalid expense date.");
    }

    const nextPayerId = data.paidByMemberId ?? existing.paidByMemberId;
    const nextSplitType = data.splitType ?? existing.splitType;
    const nextTitle = data.title ?? existing.title;
    const nextCategory = data.category ?? existing.category;
    const nextFixed = data.isFixedPrepaid ?? existing.isFixedPrepaid;

    const dbMembers = await prisma.tripMember.findMany({
      where: { tripId },
      include: { user: { select: { name: true } } },
    });
    const financeMembers: FinanceMember[] = dbMembers.map((m) => ({
      id: m.id,
      name: m.user.name,
      role: m.role,
      status: m.status,
      joinedAt: m.joinedAt,
      leftAt: m.leftAt,
    }));

    const rawParticipants =
      data.participants?.map((p) => ({
        memberId: p.memberId,
        shareMinor:
          p.shareMinor ??
          (p.shareMajor !== undefined
            ? toMinorUnits(p.shareMajor, currency)
            : undefined),
        explicitInclude: p.explicitInclude,
      })) ??
      existing.participants.map((p) => ({
        memberId: p.memberId,
        shareMinor: p.shareMinor,
        explicitInclude: p.explicitInclude,
      }));

    let computedShares;
    try {
      computedShares = validateAndComputeExpenseShares(
        {
          id: existing.id,
          title: nextTitle,
          amountMinor: nextAmountMinor,
          category: nextCategory,
          expenseDate: nextDate,
          paidByMemberId: nextPayerId,
          splitType: nextSplitType,
          isFixedPrepaid: nextFixed,
          participants: rawParticipants,
        },
        financeMembers,
        { actorIsAdmin: access.member.role === "ADMIN" }
      );
    } catch (err) {
      if (err instanceof FinanceValidationError) {
        throw new ApiError(400, err.message, "FINANCE_VALIDATION_ERROR");
      }
      throw err;
    }

    await prisma.$transaction(async (tx) => {
      if (data.expectedExpenseVersion !== undefined) {
        const res = await tx.expense.updateMany({
          where: { id: expenseId, version: data.expectedExpenseVersion },
          data: { version: { increment: 1 } },
        });
        if (res.count === 0) {
          throw new ApiError(
            409,
            "This expense was modified by another member. Please refresh before saving.",
            "VERSION_CONFLICT"
          );
        }
      }

      await bumpTripVersion(tx, tripId);

      await tx.expense.update({
        where: { id: expenseId },
        data: {
          title: nextTitle,
          amountMinor: nextAmountMinor,
          category: nextCategory,
          expenseDate: nextDate,
          paidByMemberId: nextPayerId,
          splitType: nextSplitType,
          isFixedPrepaid: nextFixed,
          ...(data.description !== undefined
            ? { description: data.description }
            : {}),
          ...(data.receiptUrl !== undefined
            ? { receiptUrl: data.receiptUrl }
            : {}),
          ...(data.expectedExpenseVersion === undefined
            ? { version: { increment: 1 } }
            : {}),
        },
      });

      await tx.expenseParticipant.deleteMany({ where: { expenseId } });
      await tx.expenseParticipant.createMany({
        data: computedShares.map((s) => ({
          expenseId,
          memberId: s.memberId,
          shareMinor: s.shareMinor,
          explicitInclude: s.explicitInclude,
        })),
      });

      await syncTripSettlements(tx, tripId);

      await logTripActivity(tx, {
        tripId,
        actorId: access.user.id,
        action: "EXPENSE_UPDATED",
        summary: `${access.user.name} updated expense "${nextTitle}" (${formatMinorCurrency(nextAmountMinor, currency)})`,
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
  context: { params: Promise<{ tripId: string; expenseId: string }> }
) {
  try {
    const { tripId, expenseId } = await context.params;
    const access = await requireTripAccess(tripId, {
      requireActiveMember: true,
      requireActiveTrip: true,
    });

    const existing = await prisma.expense.findUnique({ where: { id: expenseId } });
    if (!existing || existing.tripId !== tripId) {
      throw new ApiError(404, "Expense not found on this trip.");
    }

    if (
      access.member.role !== "ADMIN" &&
      existing.createdById !== access.user.id
    ) {
      throw new ApiError(
        403,
        "Only a Trip Admin or the expense creator can delete this expense."
      );
    }

    await prisma.$transaction(async (tx) => {
      await bumpTripVersion(tx, tripId);
      await tx.expense.delete({ where: { id: expenseId } });
      await syncTripSettlements(tx, tripId);
      await logTripActivity(tx, {
        tripId,
        actorId: access.user.id,
        action: "EXPENSE_DELETED",
        summary: `${access.user.name} removed expense "${existing.title}"`,
      });
    });

    const trip = await getHydratedTrip(tripId);
    return NextResponse.json({ trip });
  } catch (error) {
    return handleApiError(error);
  }
}
