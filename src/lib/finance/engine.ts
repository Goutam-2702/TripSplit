export type MemberRoleType = "ADMIN" | "MEMBER";
export type MembershipStatusType = "ACTIVE" | "LEFT" | "REMOVED";
export type ExpenseCategoryType =
  | "STAY"
  | "FOOD"
  | "TRANSPORT"
  | "ACTIVITIES"
  | "SHOPPING"
  | "OTHER";
export type SplitTypeMode = "EQUAL" | "EXACT";

export interface FinanceMember {
  id: string;
  name: string;
  role: MemberRoleType;
  status: MembershipStatusType;
  joinedAt: Date | string;
  leftAt?: Date | string | null;
}

export interface ExpenseParticipantInput {
  memberId: string;
  shareMinor?: number;
  explicitInclude?: boolean;
}

export interface FinanceExpenseInput {
  id?: string;
  title: string;
  amountMinor: number;
  category: ExpenseCategoryType;
  expenseDate: Date | string;
  paidByMemberId: string;
  splitType: SplitTypeMode;
  isFixedPrepaid?: boolean;
  participants: ExpenseParticipantInput[];
}

export interface NormalizedParticipantShare {
  memberId: string;
  shareMinor: number;
  explicitInclude: boolean;
}

export interface EligibilityResult {
  eligible: boolean;
  reason:
    | "ELIGIBLE"
    | "LATE_JOINER"
    | "EARLY_LEAVER"
    | "REMOVED_MEMBER"
    | "EXPLICIT_ADMIN_OVERRIDE";
}

export interface ComputedMemberBalance {
  memberId: string;
  name: string;
  status: MembershipStatusType;
  role: MemberRoleType;
  totalPaidMinor: number;
  totalConsumedMinor: number;
  netBalanceMinor: number;
}

export interface SimplifiedTransfer {
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  amountMinor: number;
}

export interface CategoryTotal {
  category: ExpenseCategoryType;
  totalMinor: number;
  percentage: number;
  count: number;
}

export interface DailyTotal {
  dateKey: string;
  label: string;
  totalMinor: number;
  cumulativeMinor: number;
  count: number;
}

export interface TripInsights {
  mostExpensiveDay: DailyTotal | null;
  highestCategory: CategoryTotal | null;
  topPayer: ComputedMemberBalance | null;
  budgetMinor: number | null;
  budgetRemainingMinor: number | null;
  budgetUtilizationPct: number | null;
}

export interface TripFinancialSummary {
  totalTripCostMinor: number;
  expenseCount: number;
  averagePerMemberMinor: number;
  memberBalances: ComputedMemberBalance[];
  simplifiedTransfers: SimplifiedTransfer[];
  categoryTotals: CategoryTotal[];
  dailyTotals: DailyTotal[];
  insights: TripInsights;
}

export class FinanceValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FinanceValidationError";
  }
}

function toTimestamp(value: Date | string): number {
  const date = value instanceof Date ? value : new Date(value);
  const ms = date.getTime();
  if (Number.isNaN(ms)) {
    throw new FinanceValidationError("Invalid date provided.");
  }
  return ms;
}

/**
 * Checks whether a trip member is eligible for an expense at `expenseDate`.
 * - Late joiner: joinedAt > expenseDate -> excluded by default unless explicitInclude && actorIsAdmin.
 * - Early leaver: leftAt != null && expenseDate > leftAt -> excluded by default unless explicitInclude && actorIsAdmin.
 * - Removed member: excluded unless explicitInclude && actorIsAdmin.
 */
export function checkMemberEligibility(
  member: FinanceMember,
  expenseDate: Date | string,
  options?: {
    explicitInclude?: boolean;
    actorIsAdmin?: boolean;
  }
): EligibilityResult {
  const expMs = toTimestamp(expenseDate);
  const joinedMs = toTimestamp(member.joinedAt);
  const leftMs = member.leftAt ? toTimestamp(member.leftAt) : null;

  const isLateJoiner = joinedMs > expMs;
  const isEarlyLeaver = leftMs !== null && expMs > leftMs;
  const isRemoved = member.status === "REMOVED";

  if (!isLateJoiner && !isEarlyLeaver && !isRemoved) {
    return { eligible: true, reason: "ELIGIBLE" };
  }

  if (options?.explicitInclude && options?.actorIsAdmin) {
    return { eligible: true, reason: "EXPLICIT_ADMIN_OVERRIDE" };
  }

  if (isRemoved) {
    return { eligible: false, reason: "REMOVED_MEMBER" };
  }
  if (isLateJoiner) {
    return { eligible: false, reason: "LATE_JOINER" };
  }
  return { eligible: false, reason: "EARLY_LEAVER" };
}

/**
 * Returns default eligible members for a given expense timestamp.
 */
export function getDefaultEligibleMembers(
  members: FinanceMember[],
  expenseDate: Date | string
): FinanceMember[] {
  return members.filter(
    (m) => checkMemberEligibility(m, expenseDate).eligible
  );
}

/**
 * Splits an integer minor-unit amount equally among `participantIds`.
 * Uses floor division and distributes any remainder 1 minor unit at a time
 * deterministically so the sum ALWAYS equals `amountMinor` exactly.
 */
export function computeEqualSplitShares(
  amountMinor: number,
  participantIds: string[]
): Map<string, number> {
  if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
    throw new FinanceValidationError(
      "Expense amount must be a positive integer in minor units."
    );
  }
  const uniqueIds = Array.from(new Set(participantIds));
  if (uniqueIds.length === 0) {
    throw new FinanceValidationError(
      "At least one participant is required for an expense."
    );
  }

  const sortedIds = [...uniqueIds].sort();
  const count = sortedIds.length;
  const baseShare = Math.floor(amountMinor / count);
  const remainder = amountMinor - baseShare * count;

  const result = new Map<string, number>();
  sortedIds.forEach((id, idx) => {
    result.set(id, baseShare + (idx < remainder ? 1 : 0));
  });

  return result;
}

/**
 * Validates and normalizes an expense's participant shares, enforcing:
 * - Positive integer amountMinor
 * - Valid payer membership
 * - Late joiner / early leaver rules (with explicit Admin override support)
 * - Exact sum matching for EXACT splits
 * - Exact remainder-safe allocation for EQUAL splits
 */
export function validateAndComputeExpenseShares(
  expense: FinanceExpenseInput,
  members: FinanceMember[],
  options?: { actorIsAdmin?: boolean }
): NormalizedParticipantShare[] {
  if (!Number.isInteger(expense.amountMinor) || expense.amountMinor <= 0) {
    throw new FinanceValidationError(
      "Expense amount must be greater than zero."
    );
  }

  const memberMap = new Map(members.map((m) => [m.id, m]));
  const payer = memberMap.get(expense.paidByMemberId);
  if (!payer) {
    throw new FinanceValidationError("Selected payer is not a member of this trip.");
  }
  if (payer.status === "REMOVED") {
    throw new FinanceValidationError("A removed member cannot be set as the payer.");
  }

  if (!expense.participants || expense.participants.length === 0) {
    throw new FinanceValidationError(
      "Select at least one participant to split this expense."
    );
  }

  // Deduplicate participants by memberId
  const seen = new Set<string>();
  const deduped: ExpenseParticipantInput[] = [];
  for (const p of expense.participants) {
    if (seen.has(p.memberId)) {
      throw new FinanceValidationError(
        "Duplicate participant detected in expense split."
      );
    }
    seen.add(p.memberId);
    deduped.push(p);
  }

  const validatedParticipants: Array<{
    member: FinanceMember;
    input: ExpenseParticipantInput;
    explicitOverride: boolean;
  }> = [];

  for (const p of deduped) {
    const member = memberMap.get(p.memberId);
    if (!member) {
      throw new FinanceValidationError(
        `Participant ${p.memberId} does not belong to this trip.`
      );
    }

    const eligibility = checkMemberEligibility(member, expense.expenseDate, {
      explicitInclude: Boolean(p.explicitInclude),
      actorIsAdmin: Boolean(options?.actorIsAdmin),
    });

    if (!eligibility.eligible) {
      if (eligibility.reason === "LATE_JOINER") {
        throw new FinanceValidationError(
          `${member.name} joined after this expense date. Only a Trip Admin can explicitly include a late joiner in an earlier expense.`
        );
      }
      if (eligibility.reason === "EARLY_LEAVER") {
        throw new FinanceValidationError(
          `${member.name} left before this expense date. Only a Trip Admin can explicitly include a departed member.`
        );
      }
      throw new FinanceValidationError(
        `${member.name} is not eligible for this expense.`
      );
    }

    validatedParticipants.push({
      member,
      input: p,
      explicitOverride: eligibility.reason === "EXPLICIT_ADMIN_OVERRIDE",
    });
  }

  if (expense.splitType === "EQUAL") {
    const shareMap = computeEqualSplitShares(
      expense.amountMinor,
      validatedParticipants.map((v) => v.member.id)
    );
    return validatedParticipants.map((v) => ({
      memberId: v.member.id,
      shareMinor: shareMap.get(v.member.id) ?? 0,
      explicitInclude: v.explicitOverride || Boolean(v.input.explicitInclude),
    }));
  }

  // EXACT split validation
  let totalExact = 0;
  const shares: NormalizedParticipantShare[] = [];

  for (const v of validatedParticipants) {
    const share = v.input.shareMinor;
    if (share === undefined || !Number.isInteger(share) || share < 0) {
      throw new FinanceValidationError(
        `Exact share for ${v.member.name} must be a non-negative integer in minor units.`
      );
    }
    totalExact += share;
    shares.push({
      memberId: v.member.id,
      shareMinor: share,
      explicitInclude: v.explicitOverride || Boolean(v.input.explicitInclude),
    });
  }

  if (totalExact !== expense.amountMinor) {
    const diff = expense.amountMinor - totalExact;
    throw new FinanceValidationError(
      `Exact split shares (${totalExact} minor units) do not equal total expense (${expense.amountMinor} minor units). Difference: ${diff}.`
    );
  }

  return shares;
}

/**
 * Simplifies debts among members using deterministic net-balance matching:
 * 1. Exact 1-to-1 pair matching (reduces splits on disconnected sub-graphs).
 * 2. Greedy matching of largest debtor to largest creditor.
 * Guarantees sum of all transfers settles every non-zero balance to 0 in <= N-1 transfers.
 */
export function simplifyDebts(
  balances: Array<{ memberId: string; name: string; netBalanceMinor: number }>
): SimplifiedTransfer[] {
  const creditors = balances
    .filter((b) => b.netBalanceMinor > 0)
    .map((b) => ({
      memberId: b.memberId,
      name: b.name,
      amount: b.netBalanceMinor,
    }))
    .sort((a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId));

  const debtors = balances
    .filter((b) => b.netBalanceMinor < 0)
    .map((b) => ({
      memberId: b.memberId,
      name: b.name,
      amount: Math.abs(b.netBalanceMinor),
    }))
    .sort((a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId));

  const transfers: SimplifiedTransfer[] = [];

  // Pass 1: O(N) exact 1-to-1 debtor/creditor matching via hash map
  const creditorsByAmount = new Map<number, typeof creditors>();
  for (const c of creditors) {
    const bucket = creditorsByAmount.get(c.amount) ?? [];
    bucket.push(c);
    creditorsByAmount.set(c.amount, bucket);
  }

  for (const debtor of debtors) {
    if (debtor.amount === 0) continue;
    const bucket = creditorsByAmount.get(debtor.amount);
    const exactCreditor = bucket?.find((c) => c.amount > 0);
    if (exactCreditor) {
      transfers.push({
        fromMemberId: debtor.memberId,
        fromName: debtor.name,
        toMemberId: exactCreditor.memberId,
        toName: exactCreditor.name,
        amountMinor: debtor.amount,
      });
      debtor.amount = 0;
      exactCreditor.amount = 0;
    }
  }

  // Pass 2: O(N log N) two-pointer settlement across remaining non-zero balances
  const remDebtors = debtors.filter((d) => d.amount > 0);
  const remCreditors = creditors.filter((c) => c.amount > 0);
  let dIdx = 0;
  let cIdx = 0;

  while (dIdx < remDebtors.length && cIdx < remCreditors.length) {
    const debtor = remDebtors[dIdx];
    const creditor = remCreditors[cIdx];
    const amountMinor = Math.min(debtor.amount, creditor.amount);

    transfers.push({
      fromMemberId: debtor.memberId,
      fromName: debtor.name,
      toMemberId: creditor.memberId,
      toName: creditor.name,
      amountMinor,
    });

    debtor.amount -= amountMinor;
    creditor.amount -= amountMinor;
    if (debtor.amount === 0) dIdx += 1;
    if (creditor.amount === 0) cIdx += 1;
  }

  return transfers;
}

export interface LedgerExpenseRecord {
  id: string;
  amountMinor: number;
  category: ExpenseCategoryType;
  expenseDate: Date | string;
  paidByMemberId: string;
  participants: Array<{ memberId: string; shareMinor: number }>;
}

/**
 * Computes complete deterministic trip financial balances, simplified settlement plan,
 * category totals, daily spending trend, and smart insights.
 */
export function computeTripFinancials(
  members: FinanceMember[],
  expenses: LedgerExpenseRecord[],
  options?: { budgetMinor?: number | null }
): TripFinancialSummary {
  const paidMap = new Map<string, number>();
  const consumedMap = new Map<string, number>();

  for (const m of members) {
    paidMap.set(m.id, 0);
    consumedMap.set(m.id, 0);
  }

  let totalTripCostMinor = 0;

  const categoryMap = new Map<
    ExpenseCategoryType,
    { totalMinor: number; count: number }
  >();
  const allCategories: ExpenseCategoryType[] = [
    "STAY",
    "FOOD",
    "TRANSPORT",
    "ACTIVITIES",
    "SHOPPING",
    "OTHER",
  ];
  for (const cat of allCategories) {
    categoryMap.set(cat, { totalMinor: 0, count: 0 });
  }

  const dailyMap = new Map<string, { totalMinor: number; count: number }>();

  for (const exp of expenses) {
    totalTripCostMinor += exp.amountMinor;
    paidMap.set(
      exp.paidByMemberId,
      (paidMap.get(exp.paidByMemberId) ?? 0) + exp.amountMinor
    );

    for (const p of exp.participants) {
      consumedMap.set(
        p.memberId,
        (consumedMap.get(p.memberId) ?? 0) + p.shareMinor
      );
    }

    const catEntry = categoryMap.get(exp.category) ?? {
      totalMinor: 0,
      count: 0,
    };
    catEntry.totalMinor += exp.amountMinor;
    catEntry.count += 1;
    categoryMap.set(exp.category, catEntry);

    const d = exp.expenseDate instanceof Date ? exp.expenseDate : new Date(exp.expenseDate);
    const dateKey = Number.isNaN(d.getTime())
      ? "unknown"
      : d.toISOString().slice(0, 10);
    const dayEntry = dailyMap.get(dateKey) ?? { totalMinor: 0, count: 0 };
    dayEntry.totalMinor += exp.amountMinor;
    dayEntry.count += 1;
    dailyMap.set(dateKey, dayEntry);
  }

  const memberBalances: ComputedMemberBalance[] = members.map((m) => {
    const totalPaidMinor = paidMap.get(m.id) ?? 0;
    const totalConsumedMinor = consumedMap.get(m.id) ?? 0;
    return {
      memberId: m.id,
      name: m.name,
      status: m.status,
      role: m.role,
      totalPaidMinor,
      totalConsumedMinor,
      netBalanceMinor: totalPaidMinor - totalConsumedMinor,
    };
  });

  const simplifiedTransfers = simplifyDebts(memberBalances);

  const categoryTotals: CategoryTotal[] = Array.from(categoryMap.entries())
    .map(([category, data]) => ({
      category,
      totalMinor: data.totalMinor,
      count: data.count,
      percentage:
        totalTripCostMinor > 0
          ? Math.round((data.totalMinor / totalTripCostMinor) * 1000) / 10
          : 0,
    }))
    .filter((c) => c.totalMinor > 0)
    .sort((a, b) => b.totalMinor - a.totalMinor);

  let runningCumulative = 0;
  const dailyTotals: DailyTotal[] = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateKey, data]) => {
      runningCumulative += data.totalMinor;
      const parsed = new Date(`${dateKey}T00:00:00Z`);
      const label = Number.isNaN(parsed.getTime())
        ? dateKey
        : parsed.toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            timeZone: "UTC",
          });
      return {
        dateKey,
        label,
        totalMinor: data.totalMinor,
        cumulativeMinor: runningCumulative,
        count: data.count,
      };
    });

  const activeOrIncludedCount = members.filter(
    (m) => m.status !== "REMOVED"
  ).length;
  const averagePerMemberMinor =
    activeOrIncludedCount > 0
      ? Math.round(totalTripCostMinor / activeOrIncludedCount)
      : 0;

  const mostExpensiveDay =
    dailyTotals.length > 0
      ? [...dailyTotals].sort((a, b) => b.totalMinor - a.totalMinor)[0]
      : null;
  const highestCategory = categoryTotals.length > 0 ? categoryTotals[0] : null;
  const topPayer =
    memberBalances.length > 0
      ? [...memberBalances].sort(
          (a, b) => b.totalPaidMinor - a.totalPaidMinor
        )[0]
      : null;

  const budgetMinor = options?.budgetMinor ?? null;
  const budgetRemainingMinor =
    budgetMinor !== null ? budgetMinor - totalTripCostMinor : null;
  const budgetUtilizationPct =
    budgetMinor !== null && budgetMinor > 0
      ? Math.round((totalTripCostMinor / budgetMinor) * 1000) / 10
      : null;

  return {
    totalTripCostMinor,
    expenseCount: expenses.length,
    averagePerMemberMinor,
    memberBalances,
    simplifiedTransfers,
    categoryTotals,
    dailyTotals,
    insights: {
      mostExpensiveDay,
      highestCategory,
      topPayer: topPayer && topPayer.totalPaidMinor > 0 ? topPayer : null,
      budgetMinor,
      budgetRemainingMinor,
      budgetUtilizationPct,
    },
  };
}

/**
 * Shared adapter that maps DB member & expense records into computeTripFinancials.
 */
export function buildTripFinancialsFromRecords(
  members: Array<{
    id: string;
    role: MemberRoleType;
    status: MembershipStatusType;
    joinedAt: Date | string;
    leftAt?: Date | string | null;
    user: { name: string };
  }>,
  expenses: Array<{
    id: string;
    amountMinor: number;
    category: ExpenseCategoryType;
    expenseDate: Date | string;
    paidByMemberId: string;
    participants: Array<{ memberId: string; shareMinor: number }>;
  }>,
  options?: { budgetMinor?: number | null }
): TripFinancialSummary {
  return computeTripFinancials(
    members.map((m) => ({
      id: m.id,
      name: m.user.name,
      role: m.role,
      status: m.status,
      joinedAt: m.joinedAt,
      leftAt: m.leftAt,
    })),
    expenses.map((e) => ({
      id: e.id,
      amountMinor: e.amountMinor,
      category: e.category,
      expenseDate: e.expenseDate,
      paidByMemberId: e.paidByMemberId,
      participants: e.participants,
    })),
    options
  );
}
