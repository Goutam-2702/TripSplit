"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import {
  Edit3,
  FileImage,
  Filter,
  Lock,
  Plus,
  Receipt,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { UserAvatar } from "@/components/UserAvatar";
import { useToast } from "@/components/ui/toast";
import { formatDateTimeShort, formatMinorCurrency } from "@/lib/utils";
import type {
  ExpenseCategory,
  ExpenseDTO,
  HydratedTripDTO,
} from "@/types/trip";

const CATEGORY_BADGE: Record<
  ExpenseCategory,
  { label: string; variant: "blue" | "orange" | "green" | "purple" | "amber" | "default" }
> = {
  STAY: { label: "Stay", variant: "blue" },
  FOOD: { label: "Food", variant: "orange" },
  TRANSPORT: { label: "Transport", variant: "green" },
  ACTIVITIES: { label: "Activities", variant: "purple" },
  SHOPPING: { label: "Shopping", variant: "amber" },
  OTHER: { label: "Other", variant: "default" },
};

export function ExpensesTab({
  trip,
  currentUserId,
  isAdmin,
  canEdit,
  onAddExpense,
  onEditExpense,
  onTripUpdated,
}: {
  trip: HydratedTripDTO;
  currentUserId: string;
  isAdmin: boolean;
  canEdit: boolean;
  onAddExpense: () => void;
  onEditExpense: (expense: ExpenseDTO) => void;
  onTripUpdated: (trip: HydratedTripDTO) => void;
}) {
  const { toast } = useToast();
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [payerFilter, setPayerFilter] = useState<string>("ALL");
  const [previewReceipt, setPreviewReceipt] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return trip.expenses.filter((e) => {
      if (categoryFilter !== "ALL" && e.category !== categoryFilter) {
        return false;
      }
      if (payerFilter !== "ALL" && e.paidByMemberId !== payerFilter) {
        return false;
      }
      return true;
    });
  }, [trip.expenses, categoryFilter, payerFilter]);

  const handleDelete = async (expense: ExpenseDTO) => {
    setDeletingId(expense.id);
    try {
      const res = await fetch(
        `/api/trips/${trip.id}/expenses/${expense.id}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok) {
        toast({ title: json.error || "Delete failed", type: "error" });
        return;
      }
      onTripUpdated(json.trip);
      toast({ title: `Deleted "${expense.title}"`, type: "info" });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 border-b border-slate-100">
          <div>
            <CardTitle className="text-lg">Expense Ledger</CardTitle>
            <p className="text-sm text-slate-500">
              {trip.expenses.length} recorded expenses · Total{" "}
              <span className="font-mono font-bold text-slate-800">
                {formatMinorCurrency(
                  trip.financials.totalTripCostMinor,
                  trip.baseCurrency
                )}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Filter className="h-3.5 w-3.5" />
            </div>
            <Select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-9 w-auto text-xs"
            >
              <option value="ALL">All Categories</option>
              <option value="STAY">Stay</option>
              <option value="FOOD">Food</option>
              <option value="TRANSPORT">Transport</option>
              <option value="ACTIVITIES">Activities</option>
              <option value="SHOPPING">Shopping</option>
              <option value="OTHER">Other</option>
            </Select>

            <Select
              value={payerFilter}
              onChange={(e) => setPayerFilter(e.target.value)}
              className="h-9 w-auto text-xs"
            >
              <option value="ALL">All Payers</option>
              {trip.members.map((m) => (
                <option key={m.id} value={m.id}>
                  Paid by {m.user.name}
                </option>
              ))}
            </Select>

            {canEdit && (
              <Button size="sm" onClick={onAddExpense}>
                <Plus className="h-4 w-4" />
                Add Expense
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="pt-5">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 py-12 text-center">
              <Receipt className="mx-auto h-9 w-9 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-700">
                No expenses match your filter
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Record shared bookings, meals, or transport costs in seconds.
              </p>
              {canEdit && (
                <Button size="sm" className="mt-4" onClick={onAddExpense}>
                  <Plus className="h-4 w-4" />
                  Add First Expense
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((expense) => {
                const catMeta = CATEGORY_BADGE[expense.category];
                const canModify =
                  canEdit &&
                  (isAdmin || expense.createdById === currentUserId);

                return (
                  <div
                    key={expense.id}
                    className="rounded-2xl border border-slate-200/80 bg-white p-4 transition hover:border-blue-200"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={catMeta.variant}>
                            {catMeta.label}
                          </Badge>
                          <h4 className="text-base font-bold text-slate-900">
                            {expense.title}
                          </h4>
                          {expense.isFixedPrepaid && (
                            <Badge variant="navy">
                              <Lock className="h-3 w-3" />
                              Fixed / Prepaid
                            </Badge>
                          )}
                          <Badge variant="default">
                            {expense.splitType === "EQUAL"
                              ? "Equal Split"
                              : "Exact Split"}
                          </Badge>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                            <UserAvatar
                              name={expense.paidBy.user.name}
                              avatarColor={expense.paidBy.user.avatarColor}
                              size="xs"
                            />
                            Paid by {expense.paidBy.user.name}
                          </span>
                          <span>·</span>
                          <span>{formatDateTimeShort(expense.expenseDate)}</span>
                        </div>

                        {expense.description && (
                          <p className="text-xs text-slate-600">
                            {expense.description}
                          </p>
                        )}

                        {/* Participant shares breakdown */}
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {expense.participants.map((p) => (
                            <span
                              key={p.id}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium ${
                                p.explicitInclude
                                  ? "border-orange-200 bg-orange-50 text-orange-800"
                                  : "border-slate-200 bg-slate-50 text-slate-700"
                              }`}
                            >
                              {p.explicitInclude && (
                                <ShieldAlert className="h-3 w-3 text-orange-600" />
                              )}
                              {p.member.user.name.split(" ")[0]}:{" "}
                              <span className="font-mono font-bold tabular-nums">
                                {formatMinorCurrency(
                                  p.shareMinor,
                                  trip.baseCurrency
                                )}
                              </span>
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                        <div className="text-right">
                          <p className="font-mono text-lg font-extrabold text-slate-900 tabular-nums">
                            {formatMinorCurrency(
                              expense.amountMinor,
                              trip.baseCurrency
                            )}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {expense.participants.length} participant
                            {expense.participants.length === 1 ? "" : "s"}
                          </p>
                        </div>

                        <div className="flex items-center gap-1">
                          {expense.receiptUrl && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setPreviewReceipt(expense.receiptUrl)
                              }
                            >
                              <FileImage className="h-3.5 w-3.5 text-blue-600" />
                              Receipt
                            </Button>
                          )}
                          {canModify && (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => onEditExpense(expense)}
                                title="Edit expense"
                              >
                                <Edit3 className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                disabled={deletingId === expense.id}
                                onClick={() => handleDelete(expense)}
                                className="text-rose-600 hover:bg-rose-50"
                                title="Delete expense"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Modal
        open={Boolean(previewReceipt)}
        onOpenChange={(o) => !o && setPreviewReceipt(null)}
        title="Expense Receipt"
      >
        {previewReceipt && (
          <div className="relative h-[65vh] w-full rounded-xl bg-slate-100 overflow-hidden">
            <Image
              src={previewReceipt}
              alt="Expense receipt"
              fill
              className="object-contain"
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
