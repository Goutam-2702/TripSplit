import { describe, expect, it, beforeEach } from "vitest";
import { computeTripFinancials, type FinanceMember } from "@/lib/finance/engine";
import { createSessionToken, hashPassword, verifyPassword, verifySessionToken } from "@/lib/auth";
import { checkRateLimit, clearRateLimitsForTest } from "@/lib/rate-limit";
import { isSafeHttpUrl, isSafeReceiptUrl } from "@/lib/validation";

describe("Security, Validation, Rate Limiting & Rajasthan E2E Ledger", () => {
  beforeEach(() => {
    clearRateLimitsForTest();
  });

  it("hashes and verifies passwords and rejects tampered JWT tokens", async () => {
    const hash = await hashPassword("TripSplit#2026");
    expect(hash).not.toBe("TripSplit#2026");
    expect(await verifyPassword("TripSplit#2026", hash)).toBe(true);
    expect(await verifyPassword("wrong-pass", hash)).toBe(false);

    const token = await createSessionToken({
      userId: "user-1",
      email: "aman@tripsplit.demo",
      name: "Aman",
    });
    const decoded = await verifySessionToken(token);
    expect(decoded?.userId).toBe("user-1");
    expect(decoded?.email).toBe("aman@tripsplit.demo");

    // Tampered token must fail verification
    const tampered = token.slice(0, -4) + "xxxx";
    expect(await verifySessionToken(tampered)).toBeNull();
  });

  it("validates safe URLs and receipt image data URIs against XSS schemes", () => {
    expect(isSafeHttpUrl("https://example.com/photo.jpg")).toBe(true);
    expect(isSafeHttpUrl("http://localhost:3000/a.png")).toBe(true);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("data:text/html,<script>alert(1)</script>")).toBe(false);

    expect(isSafeReceiptUrl("data:image/png;base64,iVBORw0KGgo=")).toBe(true);
    expect(isSafeReceiptUrl("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
    expect(isSafeReceiptUrl("javascript:alert(1)")).toBe(false);
  });

  it("enforces sliding-window rate limits cleanly", () => {
    for (let i = 0; i < 3; i++) {
      const res = checkRateLimit("ip-1", { maxRequests: 3, windowMs: 60_000 });
      expect(res.allowed).toBe(true);
    }
    const blocked = checkRateLimit("ip-1", { maxRequests: 3, windowMs: 60_000 });
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });

  it("reproduces the full Rajasthan Day 1-6 scenario with exact analytics & settlement", () => {
    const day1 = "2026-12-01T06:00:00.000Z";
    const day2 = "2026-12-02T20:00:00.000Z";
    const day3 = "2026-12-03T11:30:00.000Z";
    const day4 = "2026-12-04T09:00:00.000Z";
    const day5 = "2026-12-05T19:00:00.000Z";

    const members: FinanceMember[] = [
      { id: "aman", name: "Aman", role: "ADMIN", status: "ACTIVE", joinedAt: day1 },
      { id: "riya", name: "Riya", role: "MEMBER", status: "ACTIVE", joinedAt: day1 },
      { id: "karan", name: "Karan", role: "MEMBER", status: "ACTIVE", joinedAt: day1 },
      { id: "neha", name: "Neha", role: "MEMBER", status: "ACTIVE", joinedAt: day4 },
    ];

    const summary = computeTripFinancials(
      members,
      [
        {
          id: "e1",
          amountMinor: 900000,
          category: "STAY",
          expenseDate: "2026-12-01T11:00:00.000Z",
          paidByMemberId: "aman",
          participants: [
            { memberId: "aman", shareMinor: 300000 },
            { memberId: "riya", shareMinor: 300000 },
            { memberId: "karan", shareMinor: 300000 },
          ],
        },
        {
          id: "e2",
          amountMinor: 240000,
          category: "FOOD",
          expenseDate: day2,
          paidByMemberId: "riya",
          participants: [
            { memberId: "aman", shareMinor: 80000 },
            { memberId: "riya", shareMinor: 80000 },
            { memberId: "karan", shareMinor: 80000 },
          ],
        },
        {
          id: "e3",
          amountMinor: 60000,
          category: "FOOD",
          expenseDate: day3,
          paidByMemberId: "aman",
          participants: [
            { memberId: "aman", shareMinor: 20000 },
            { memberId: "riya", shareMinor: 20000 },
            { memberId: "karan", shareMinor: 20000 },
          ],
        },
        {
          id: "e4",
          amountMinor: 120000,
          category: "TRANSPORT",
          expenseDate: "2026-12-04T11:00:00.000Z",
          paidByMemberId: "karan",
          participants: [
            { memberId: "aman", shareMinor: 30000 },
            { memberId: "riya", shareMinor: 30000 },
            { memberId: "karan", shareMinor: 30000 },
            { memberId: "neha", shareMinor: 30000 },
          ],
        },
        {
          id: "e5",
          amountMinor: 200000,
          category: "ACTIVITIES",
          expenseDate: day5,
          paidByMemberId: "riya",
          participants: [
            { memberId: "aman", shareMinor: 50000 },
            { memberId: "riya", shareMinor: 50000 },
            { memberId: "karan", shareMinor: 50000 },
            { memberId: "neha", shareMinor: 50000 },
          ],
        },
      ],
      { budgetMinor: 2000000 }
    );

    expect(summary.totalTripCostMinor).toBe(1520000);
    expect(summary.insights.budgetUtilizationPct).toBe(76);
    expect(summary.insights.highestCategory?.category).toBe("STAY");
    expect(summary.insights.topPayer?.memberId).toBe("aman");
    expect(summary.simplifiedTransfers).toEqual([
      {
        fromMemberId: "karan",
        fromName: "Karan",
        toMemberId: "aman",
        toName: "Aman",
        amountMinor: 360000,
      },
      {
        fromMemberId: "neha",
        fromName: "Neha",
        toMemberId: "aman",
        toName: "Aman",
        amountMinor: 80000,
      },
      {
        fromMemberId: "riya",
        fromName: "Riya",
        toMemberId: "aman",
        toName: "Aman",
        amountMinor: 40000,
      },
    ]);
  });
});
