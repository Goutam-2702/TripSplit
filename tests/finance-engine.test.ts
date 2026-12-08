import { describe, expect, it } from "vitest";
import {
  checkMemberEligibility,
  computeEqualSplitShares,
  computeTripFinancials,
  FinanceValidationError,
  getDefaultEligibleMembers,
  simplifyDebts,
  validateAndComputeExpenseShares,
  type FinanceMember,
} from "@/lib/finance/engine";

const day1 = "2026-12-01T06:00:00.000Z";
const day2 = "2026-12-02T20:00:00.000Z";
const day3 = "2026-12-03T12:00:00.000Z";
const day4Join = "2026-12-04T09:00:00.000Z";
const day4Expense = "2026-12-04T14:00:00.000Z";
const day5Exit = "2026-12-05T10:00:00.000Z";
const day6Expense = "2026-12-06T12:00:00.000Z";

const baseMembers: FinanceMember[] = [
  { id: "aman", name: "Aman", role: "ADMIN", status: "ACTIVE", joinedAt: day1 },
  { id: "riya", name: "Riya", role: "MEMBER", status: "ACTIVE", joinedAt: day1 },
  { id: "karan", name: "Karan", role: "MEMBER", status: "ACTIVE", joinedAt: day1 },
  { id: "neha", name: "Neha", role: "MEMBER", status: "ACTIVE", joinedAt: day4Join },
];

describe("TripSplit Financial Calculation Engine", () => {
  it("1. Equal split among three participants divides cleanly", () => {
    const shares = validateAndComputeExpenseShares(
      {
        title: "Jaipur Hotel",
        amountMinor: 900000, // ₹9,000
        category: "STAY",
        expenseDate: day1,
        paidByMemberId: "aman",
        splitType: "EQUAL",
        participants: [
          { memberId: "aman" },
          { memberId: "riya" },
          { memberId: "karan" },
        ],
      },
      baseMembers
    );

    expect(shares).toHaveLength(3);
    expect(shares.every((s) => s.shareMinor === 300000)).toBe(true);
    expect(shares.reduce((sum, s) => sum + s.shareMinor, 0)).toBe(900000);
  });

  it("2. Exact split validation rejects mismatched sums and accepts exact totals", () => {
    expect(() =>
      validateAndComputeExpenseShares(
        {
          title: "Souvenirs",
          amountMinor: 100000, // ₹1,000
          category: "SHOPPING",
          expenseDate: day2,
          paidByMemberId: "riya",
          splitType: "EXACT",
          participants: [
            { memberId: "aman", shareMinor: 40000 },
            { memberId: "riya", shareMinor: 40000 },
            { memberId: "karan", shareMinor: 15000 }, // 950 total != 1000
          ],
        },
        baseMembers
      )
    ).toThrow(FinanceValidationError);

    const valid = validateAndComputeExpenseShares(
      {
        title: "Souvenirs",
        amountMinor: 100000,
        category: "SHOPPING",
        expenseDate: day2,
        paidByMemberId: "riya",
        splitType: "EXACT",
        participants: [
          { memberId: "aman", shareMinor: 45000 },
          { memberId: "riya", shareMinor: 35000 },
          { memberId: "karan", shareMinor: 20000 },
        ],
      },
      baseMembers
    );
    expect(valid.reduce((s, p) => s + p.shareMinor, 0)).toBe(100000);
  });

  it("3. Payer included in split never owes their own share to themselves", () => {
    const summary = computeTripFinancials(baseMembers.slice(0, 3), [
      {
        id: "exp1",
        amountMinor: 900000,
        category: "STAY",
        expenseDate: day1,
        paidByMemberId: "aman",
        participants: [
          { memberId: "aman", shareMinor: 300000 },
          { memberId: "riya", shareMinor: 300000 },
          { memberId: "karan", shareMinor: 300000 },
        ],
      },
    ]);

    const aman = summary.memberBalances.find((m) => m.memberId === "aman")!;
    expect(aman.totalPaidMinor).toBe(900000);
    expect(aman.totalConsumedMinor).toBe(300000);
    // Owed ₹6,000, NOT ₹9,000
    expect(aman.netBalanceMinor).toBe(600000);
    expect(summary.simplifiedTransfers).toEqual([
      {
        fromMemberId: "karan",
        fromName: "Karan",
        toMemberId: "aman",
        toName: "Aman",
        amountMinor: 300000,
      },
      {
        fromMemberId: "riya",
        fromName: "Riya",
        toMemberId: "aman",
        toName: "Aman",
        amountMinor: 300000,
      },
    ]);
  });

  it("4. Late joiner is excluded from earlier expenses by default", () => {
    const eligibleDay2 = getDefaultEligibleMembers(baseMembers, day2);
    expect(eligibleDay2.map((m) => m.id)).toEqual(["aman", "riya", "karan"]);

    expect(() =>
      validateAndComputeExpenseShares(
        {
          title: "Day 2 Dinner",
          amountMinor: 240000,
          category: "FOOD",
          expenseDate: day2,
          paidByMemberId: "riya",
          splitType: "EQUAL",
          participants: [
            { memberId: "aman" },
            { memberId: "riya" },
            { memberId: "karan" },
            { memberId: "neha" }, // joined Day 4!
          ],
        },
        baseMembers,
        { actorIsAdmin: false }
      )
    ).toThrow(/joined after this expense date/i);
  });

  it("5. Admin can explicitly include a late joiner in an earlier fixed/prepaid expense", () => {
    // Non-admin cannot override even with explicitInclude: true
    expect(() =>
      validateAndComputeExpenseShares(
        {
          title: "Pre-booked Safari",
          amountMinor: 400000,
          category: "ACTIVITIES",
          expenseDate: day1,
          paidByMemberId: "aman",
          splitType: "EQUAL",
          isFixedPrepaid: true,
          participants: [
            { memberId: "aman" },
            { memberId: "riya" },
            { memberId: "karan" },
            { memberId: "neha", explicitInclude: true },
          ],
        },
        baseMembers,
        { actorIsAdmin: false }
      )
    ).toThrow(FinanceValidationError);

    // Admin override succeeds and tags explicitInclude: true
    const shares = validateAndComputeExpenseShares(
      {
        title: "Pre-booked Safari",
        amountMinor: 400000,
        category: "ACTIVITIES",
        expenseDate: day1,
        paidByMemberId: "aman",
        splitType: "EQUAL",
        isFixedPrepaid: true,
        participants: [
          { memberId: "aman" },
          { memberId: "riya" },
          { memberId: "karan" },
          { memberId: "neha", explicitInclude: true },
        ],
      },
      baseMembers,
      { actorIsAdmin: true }
    );

    const nehaShare = shares.find((s) => s.memberId === "neha")!;
    expect(nehaShare.shareMinor).toBe(100000);
    expect(nehaShare.explicitInclude).toBe(true);
  });

  it("6. Early leaver is excluded from expenses after their departure timestamp", () => {
    const membersWithLeaver: FinanceMember[] = [
      ...baseMembers.slice(0, 2),
      {
        id: "karan",
        name: "Karan",
        role: "MEMBER",
        status: "LEFT",
        joinedAt: day1,
        leftAt: day5Exit,
      },
    ];

    // Before departure (Day 3) -> eligible
    expect(
      checkMemberEligibility(membersWithLeaver[2], day3).eligible
    ).toBe(true);

    // After departure (Day 6) -> excluded
    expect(
      checkMemberEligibility(membersWithLeaver[2], day6Expense).eligible
    ).toBe(false);

    expect(() =>
      validateAndComputeExpenseShares(
        {
          title: "Day 6 Lunch",
          amountMinor: 90000,
          category: "FOOD",
          expenseDate: day6Expense,
          paidByMemberId: "aman",
          splitType: "EQUAL",
          participants: [
            { memberId: "aman" },
            { memberId: "riya" },
            { memberId: "karan" },
          ],
        },
        membersWithLeaver,
        { actorIsAdmin: false }
      )
    ).toThrow(/left before this expense date/i);
  });

  it("7. Expense shared among selected members only leaves unselected members untouched", () => {
    const summary = computeTripFinancials(baseMembers, [
      {
        id: "exp-subset",
        amountMinor: 120000, // ₹1,200
        category: "TRANSPORT",
        expenseDate: day4Expense,
        paidByMemberId: "karan",
        participants: [
          { memberId: "karan", shareMinor: 60000 },
          { memberId: "neha", shareMinor: 60000 },
        ],
      },
    ]);

    expect(
      summary.memberBalances.find((m) => m.memberId === "aman")!.netBalanceMinor
    ).toBe(0);
    expect(
      summary.memberBalances.find((m) => m.memberId === "riya")!.netBalanceMinor
    ).toBe(0);
    expect(
      summary.memberBalances.find((m) => m.memberId === "karan")!.netBalanceMinor
    ).toBe(60000);
    expect(
      summary.memberBalances.find((m) => m.memberId === "neha")!.netBalanceMinor
    ).toBe(-60000);
  });

  it("8. Rounding with non-divisible amounts preserves exact total without losing or creating paise", () => {
    // ₹100.00 = 10000 paise divided among 3 people
    const map100 = computeEqualSplitShares(10000, ["a", "b", "c"]);
    const values = Array.from(map100.values());
    expect(values).toEqual([3334, 3333, 3333]);
    expect(values.reduce((a, b) => a + b, 0)).toBe(10000);

    // ₹1.00 = 100 paise divided among 7 people
    const map7 = computeEqualSplitShares(100, ["1", "2", "3", "4", "5", "6", "7"]);
    const sum7 = Array.from(map7.values()).reduce((a, b) => a + b, 0);
    expect(sum7).toBe(100);
  });

  it("9. Circular debts (A->B->C->A) cancel out completely in simplification", () => {
    const members3: FinanceMember[] = baseMembers.slice(0, 3);
    // Aman pays 500 for Riya, Riya pays 500 for Karan, Karan pays 500 for Aman
    const summary = computeTripFinancials(members3, [
      {
        id: "c1",
        amountMinor: 50000,
        category: "FOOD",
        expenseDate: day1,
        paidByMemberId: "aman",
        participants: [{ memberId: "riya", shareMinor: 50000 }],
      },
      {
        id: "c2",
        amountMinor: 50000,
        category: "FOOD",
        expenseDate: day2,
        paidByMemberId: "riya",
        participants: [{ memberId: "karan", shareMinor: 50000 }],
      },
      {
        id: "c3",
        amountMinor: 50000,
        category: "FOOD",
        expenseDate: day3,
        paidByMemberId: "karan",
        participants: [{ memberId: "aman", shareMinor: 50000 }],
      },
    ]);

    expect(summary.memberBalances.every((b) => b.netBalanceMinor === 0)).toBe(true);
    expect(summary.simplifiedTransfers).toEqual([]);
  });

  it("10. Multiple creditors & debtors simplify with minimal transactions and exact zero-sum settlement", () => {
    const transfers = simplifyDebts([
      { memberId: "a", name: "Aman", netBalanceMinor: 50000 },
      { memberId: "b", name: "Riya", netBalanceMinor: 30000 },
      { memberId: "c", name: "Karan", netBalanceMinor: -50000 },
      { memberId: "d", name: "Neha", netBalanceMinor: -30000 },
    ]);

    // Exact pair matching resolves in 2 transactions instead of 3!
    expect(transfers).toHaveLength(2);
    expect(transfers).toEqual([
      {
        fromMemberId: "c",
        fromName: "Karan",
        toMemberId: "a",
        toName: "Aman",
        amountMinor: 50000,
      },
      {
        fromMemberId: "d",
        fromName: "Neha",
        toMemberId: "b",
        toName: "Riya",
        amountMinor: 30000,
      },
    ]);

    // Asymmetric 5-person case: settles in <= 4 transactions and zeroes all balances
    const asymmetric = [
      { memberId: "m1", name: "M1", netBalanceMinor: 125000 },
      { memberId: "m2", name: "M2", netBalanceMinor: 45000 },
      { memberId: "m3", name: "M3", netBalanceMinor: -70000 },
      { memberId: "m4", name: "M4", netBalanceMinor: -60000 },
      { memberId: "m5", name: "M5", netBalanceMinor: -40000 },
    ];
    const plan = simplifyDebts(asymmetric);
    expect(plan.length).toBeLessThanOrEqual(4);

    // Apply transfers and verify every balance becomes 0
    const netAfter = new Map(asymmetric.map((b) => [b.memberId, b.netBalanceMinor]));
    for (const t of plan) {
      netAfter.set(t.fromMemberId, (netAfter.get(t.fromMemberId) ?? 0) + t.amountMinor);
      netAfter.set(t.toMemberId, (netAfter.get(t.toMemberId) ?? 0) - t.amountMinor);
    }
    for (const v of netAfter.values()) {
      expect(v).toBe(0);
    }
  });
});
