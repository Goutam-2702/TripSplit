"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  CircleDot,
  Lock,
  RotateCcw,
  Sparkles,
  Wallet,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/UserAvatar";
import { useToast } from "@/components/ui/toast";
import { formatDateTimeShort, formatMinorCurrency } from "@/lib/utils";
import type { HydratedTripDTO, SettlementDTO } from "@/types/trip";

export function BalancesSettlementTab({
  trip,
  currentMemberId,
  isAdmin,
  onTripUpdated,
}: {
  trip: HydratedTripDTO;
  currentMemberId: string;
  isAdmin: boolean;
  onTripUpdated: (trip: HydratedTripDTO) => void;
}) {
  const { toast } = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);

  const memberLookup = useMemo(
    () => new Map(trip.members.map((m) => [m.id, m])),
    [trip.members]
  );

  const toggleSettlementStatus = async (s: SettlementDTO) => {
    const nextStatus = s.status === "PAID" ? "PENDING" : "PAID";
    setBusyId(s.id);
    try {
      const res = await fetch(`/api/trips/${trip.id}/settlements`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          settlementId: s.id,
          status: nextStatus,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: json.error || "Failed to update", type: "error" });
        return;
      }
      onTripUpdated(json.trip);
      toast({
        title:
          nextStatus === "PAID"
            ? "Marked settlement as paid!"
            : "Reverted settlement to pending",
        type: nextStatus === "PAID" ? "success" : "info",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCloseToggle = async (action: "close" | "reopen") => {
    setClosing(true);
    try {
      const res = await fetch(`/api/trips/${trip.id}/close`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          expectedVersion: trip.version,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: json.error || "Action failed", type: "error" });
        return;
      }
      onTripUpdated(json.trip);
      toast({
        title:
          action === "close"
            ? "Trip closed & final report generated!"
            : "Trip reopened for editing",
        type: "success",
      });
    } finally {
      setClosing(false);
    }
  };

  const paidCount = trip.settlements.filter((s) => s.status === "PAID").length;

  return (
    <div className="space-y-6">
      {/* Live Balances Table */}
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 border-b border-slate-100">
          <div>
            <CardTitle className="text-lg">Live Member Balances</CardTitle>
            <p className="text-sm text-slate-500">
              Net balance = Total Paid − Actual Consumption (in exact minor
              units). Positive means owed money; negative means owes money.
            </p>
          </div>
          <Badge variant="navy" className="font-mono text-xs">
            Total Spend:{" "}
            {formatMinorCurrency(
              trip.financials.totalTripCostMinor,
              trip.baseCurrency
            )}
          </Badge>
        </CardHeader>

        <CardContent className="pt-5">
          <div className="grid gap-3 sm:grid-cols-2">
            {trip.financials.memberBalances.map((bal) => {
              const member = memberLookup.get(bal.memberId);
              const isPositive = bal.netBalanceMinor > 0;
              const isNegative = bal.netBalanceMinor < 0;

              return (
                <div
                  key={bal.memberId}
                  className={`flex items-center justify-between rounded-2xl border p-4 ${
                    isPositive
                      ? "border-emerald-200/80 bg-emerald-50/40"
                      : isNegative
                        ? "border-rose-200/80 bg-rose-50/40"
                        : "border-slate-200 bg-slate-50/50"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <UserAvatar
                      name={bal.name}
                      avatarUrl={member?.user.avatarUrl}
                      avatarColor={member?.user.avatarColor}
                      size="md"
                    />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-900">
                          {bal.name}
                        </span>
                        {bal.status === "LEFT" && (
                          <Badge variant="amber" className="text-[10px]">
                            Left
                          </Badge>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Paid{" "}
                        <span className="font-mono font-semibold text-slate-700">
                          {formatMinorCurrency(
                            bal.totalPaidMinor,
                            trip.baseCurrency
                          )}
                        </span>{" "}
                        · Share{" "}
                        <span className="font-mono font-semibold text-slate-700">
                          {formatMinorCurrency(
                            bal.totalConsumedMinor,
                            trip.baseCurrency
                          )}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <p
                      className={`font-mono text-lg font-extrabold tabular-nums ${
                        isPositive
                          ? "text-emerald-600"
                          : isNegative
                            ? "text-rose-600"
                            : "text-slate-500"
                      }`}
                    >
                      {bal.netBalanceMinor === 0
                        ? formatMinorCurrency(0, trip.baseCurrency)
                        : formatMinorCurrency(
                            bal.netBalanceMinor,
                            trip.baseCurrency,
                            { showSign: true }
                          )}
                    </p>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      {isPositive
                        ? "Is owed"
                        : isNegative
                          ? "Owes"
                          : "Settled"}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Simplified Debt Settlement Plan */}
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 border-b border-slate-100">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Sparkles className="h-5 w-5 text-orange-500" />
              Smart Simplified Settlement Plan
            </CardTitle>
            <p className="text-sm text-slate-500">
              Circular debts automatically eliminated. Settled in{" "}
              <span className="font-bold text-slate-800">
                {trip.settlements.length}
              </span>{" "}
              minimized transfer{trip.settlements.length === 1 ? "" : "s"}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {trip.settlements.length > 0 && (
              <Badge
                variant={
                  paidCount === trip.settlements.length ? "green" : "blue"
                }
              >
                {paidCount} / {trip.settlements.length} Paid
              </Badge>
            )}

            {isAdmin &&
              (trip.status === "ACTIVE" ? (
                <Button
                  variant="navy"
                  size="sm"
                  disabled={closing}
                  onClick={() => handleCloseToggle("close")}
                >
                  <Lock className="h-3.5 w-3.5" />
                  Close Trip &amp; Lock Ledger
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={closing}
                  onClick={() => handleCloseToggle("reopen")}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reopen Trip
                </Button>
              ))}
          </div>
        </CardHeader>

        <CardContent className="pt-5">
          {trip.settlements.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center">
              <Wallet className="mx-auto h-9 w-9 text-emerald-500" />
              <p className="mt-2 text-sm font-bold text-slate-800">
                All balances are settled!
              </p>
              <p className="text-xs text-slate-500">
                No payment transfers needed right now.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {trip.settlements.map((s) => {
                const canToggle =
                  isAdmin ||
                  s.fromMemberId === currentMemberId ||
                  s.toMemberId === currentMemberId;
                const isPaid = s.status === "PAID";

                return (
                  <div
                    key={s.id}
                    className={`flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between transition ${
                      isPaid
                        ? "border-emerald-200 bg-emerald-50/50"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-2">
                        <UserAvatar
                          name={s.fromMember.user.name}
                          avatarColor={s.fromMember.user.avatarColor}
                          size="sm"
                        />
                        <span className="font-bold text-slate-900">
                          {s.fromMember.user.name}
                        </span>
                      </div>

                      <div className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                        <span>pays</span>
                        <ArrowRight className="h-3.5 w-3.5 text-orange-500" />
                      </div>

                      <div className="flex items-center gap-2">
                        <UserAvatar
                          name={s.toMember.user.name}
                          avatarColor={s.toMember.user.avatarColor}
                          size="sm"
                        />
                        <span className="font-bold text-slate-900">
                          {s.toMember.user.name}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 sm:justify-end">
                      <div className="text-right">
                        <p className="font-mono text-lg font-extrabold text-slate-900 tabular-nums">
                          {formatMinorCurrency(
                            s.amountMinor,
                            trip.baseCurrency
                          )}
                        </p>
                        {isPaid && s.paidAt && (
                          <p className="text-[11px] text-emerald-700">
                            Paid {formatDateTimeShort(s.paidAt)}
                          </p>
                        )}
                      </div>

                      {canToggle ? (
                        <Button
                          size="sm"
                          variant={isPaid ? "success" : "outline"}
                          disabled={busyId === s.id}
                          onClick={() => toggleSettlementStatus(s)}
                        >
                          {isPaid ? (
                            <>
                              <CheckCircle2 className="h-4 w-4" />
                              Paid
                            </>
                          ) : (
                            <>
                              <CircleDot className="h-4 w-4 text-blue-600" />
                              Mark as Paid
                            </>
                          )}
                        </Button>
                      ) : (
                        <Badge variant={isPaid ? "green" : "default"}>
                          {isPaid ? "Paid" : "Pending"}
                        </Badge>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
