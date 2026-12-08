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

const createExpenseSchema = z.object({
  title: z.string().trim().min(2, "Expense title is required").max(140),
  amountMajor: z.number().positive("Amount must be greater than zero").optional(),
  amountMinor: z.number().int().positive().optional(),
  category: z
    .enum(["STAY", "FOOD", "TRANSPORT", "ACTIVITIES", "SHOPPING", "OTHER"])
    .default("OTHER"),
  expenseDate: z.string().min(1, "Expense date is required"),
  paidByMemberId: z.string().min(1, "Payer is required"),
  splitType: z.enum(["EQUAL", "EXACT"]).default("EQUAL"),
  isFixedPrepaid: z.boolean().default(false),
  description: z.string().trim().max(500).optional().nullable(),
  receiptUrl: z
    .string()
    .max(2_200_000)
    .refine((v) => isSafeReceiptUrl(v), "Invalid receipt URL or image format")
    .optional()
    .nullable(),
  participants: z
    .array(
      z.object({
        memberId: z.string().min(1),
        shareMajor: z.number().nonnegative().optional(),
        shareMinor: z.number().int().nonnegative().optional(),
        explicitInclude: z.boolean().optional(),
      })
    )
    .min(1, "Select at least one participant"),
  expectedVersion: z.number().int().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ tripId: string }> }
) {
  try {
    const { tripId } = await context.params;
    await requireTripAccess(tripId);

    const expenses = await prisma.expense.findMany({
      where: { tripId },
      include: {
        paidBy: {
          include: { user: { select: { id: true, name: true, avatarColor: true } } },
        },
        participants: {
          include: {
            member: {
              include: { user: { select: { id: true, name: true, avatarColor: true } } },
            },
          },
        },
      },
      orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
    });

    return NextResponse.json({ expenses });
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
      requireActiveMember: true,
      requireActiveTrip: true,
    });

    const body = await req.json();
    const data = createExpenseSchema.parse(body);

    const currency = access.trip.baseCurrency;
    const amountMinor =
      data.amountMinor ??
      (data.amountMajor !== undefined
        ? toMinorUnits(data.amountMajor, currency)
        : 0);

    if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
      throw new ApiError(400, "Expense amount must be greater than zero.");
    }

    const expenseDate = new Date(data.expenseDate);
    if (Number.isNaN(expenseDate.getTime())) {
      throw new ApiError(400, "Invalid expense date/time.");
    }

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

    let computedShares;
    try {
      computedShares = validateAndComputeExpenseShares(
        {
          title: data.title,
          amountMinor,
          category: data.category,
          expenseDate,
          paidByMemberId: data.paidByMemberId,
          splitType: data.splitType,
          isFixedPrepaid: data.isFixedPrepaid,
          participants: data.participants.map((p) => ({
            memberId: p.memberId,
            shareMinor:
              p.shareMinor ??
              (p.shareMajor !== undefined
                ? toMinorUnits(p.shareMajor, currency)
                : undefined),
            explicitInclude: p.explicitInclude,
          })),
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

    const payerName =
      financeMembers.find((m) => m.id === data.paidByMemberId)?.name ?? "Member";

    await prisma.$transaction(async (tx) => {
      await bumpTripVersion(tx, tripId, data.expectedVersion);

      const created = await tx.expense.create({
        data: {
          tripId,
          title: data.title,
          amountMinor,
          category: data.category,
          expenseDate,
          paidByMemberId: data.paidByMemberId,
          splitType: data.splitType,
          isFixedPrepaid: data.isFixedPrepaid,
          description: data.description ?? null,
          receiptUrl: data.receiptUrl ?? null,
          createdById: access.user.id,
          participants: {
            create: computedShares.map((share) => ({
              memberId: share.memberId,
              shareMinor: share.shareMinor,
              explicitInclude: share.explicitInclude,
            })),
          },
        },
      });

      await syncTripSettlements(tx, tripId);

      await logTripActivity(tx, {
        tripId,
        actorId: access.user.id,
        action: "EXPENSE_ADDED",
        summary: `${access.user.name} added "${created.title}" (${formatMinorCurrency(amountMinor, currency)}) paid by ${payerName}`,
      });
    });

    const trip = await getHydratedTrip(tripId);
    return NextResponse.json({ trip }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
