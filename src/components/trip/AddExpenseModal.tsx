"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Loader2,
  Receipt,
  ShieldAlert,
  Upload,
  X,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import {
  checkMemberEligibility,
  computeEqualSplitShares,
} from "@/lib/finance/engine";
import {
  formatMinorCurrency,
  getCurrencyMeta,
  toMajorUnits,
  toMinorUnits,
} from "@/lib/utils";
import type {
  ExpenseCategory,
  ExpenseDTO,
  HydratedTripDTO,
} from "@/types/trip";

const CATEGORIES: Array<{ value: ExpenseCategory; label: string }> = [
  { value: "STAY", label: "Stay" },
  { value: "FOOD", label: "Food" },
  { value: "TRANSPORT", label: "Transport" },
  { value: "ACTIVITIES", label: "Activities" },
  { value: "SHOPPING", label: "Shopping" },
  { value: "OTHER", label: "Other" },
];

export function AddExpenseModal({
  open,
  onOpenChange,
  trip,
  currentMemberId,
  isAdmin,
  editingExpense,
  onTripUpdated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trip: HydratedTripDTO;
  currentMemberId: string;
  isAdmin: boolean;
  editingExpense?: ExpenseDTO | null;
  onTripUpdated: (trip: HydratedTripDTO) => void;
}) {
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={editingExpense ? "Edit Expense" : "Add Group Expense"}
      description="Late joiners and early leavers are automatically excluded outside their active dates unless explicitly overridden by an Admin."
      className="max-w-2xl"
    >
      {open && (
        <AddExpenseForm
          key={editingExpense?.id ?? "new"}
          onOpenChange={onOpenChange}
          trip={trip}
          currentMemberId={currentMemberId}
          isAdmin={isAdmin}
          editingExpense={editingExpense}
          onTripUpdated={onTripUpdated}
        />
      )}
    </Modal>
  );
}

function AddExpenseForm({
  onOpenChange,
  trip,
  currentMemberId,
  isAdmin,
  editingExpense,
  onTripUpdated,
}: {
  onOpenChange: (open: boolean) => void;
  trip: HydratedTripDTO;
  currentMemberId: string;
  isAdmin: boolean;
  editingExpense?: ExpenseDTO | null;
  onTripUpdated: (trip: HydratedTripDTO) => void;
}) {
  const { toast } = useToast();
  const currencyMeta = getCurrencyMeta(trip.baseCurrency);

  const [initialNowIso] = useState(() => new Date().toISOString().slice(0, 16));

  const [title, setTitle] = useState(editingExpense?.title ?? "");
  const [amountStr, setAmountStr] = useState(
    editingExpense
      ? String(toMajorUnits(editingExpense.amountMinor, trip.baseCurrency))
      : ""
  );
  const [category, setCategory] = useState<ExpenseCategory>(
    editingExpense?.category ?? "FOOD"
  );
  const [expenseDateStr, setExpenseDateStr] = useState(
    editingExpense
      ? new Date(editingExpense.expenseDate).toISOString().slice(0, 16)
      : initialNowIso
  );
  const [paidByMemberId, setPaidByMemberId] = useState(
    editingExpense?.paidByMemberId ?? currentMemberId
  );
  const [splitType, setSplitType] = useState<"EQUAL" | "EXACT">(
    editingExpense?.splitType ?? "EQUAL"
  );
  const [isFixedPrepaid, setIsFixedPrepaid] = useState(
    editingExpense?.isFixedPrepaid ?? false
  );
  const [description, setDescription] = useState(
    editingExpense?.description ?? ""
  );
  const [receiptUrl, setReceiptUrl] = useState<string | null>(
    editingExpense?.receiptUrl ?? null
  );
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => {
    if (editingExpense) {
      return new Set(editingExpense.participants.map((p) => p.memberId));
    }
    return new Set(
      trip.members
        .filter(
          (m) =>
            checkMemberEligibility(
              {
                id: m.id,
                name: m.user.name,
                role: m.role,
                status: m.status,
                joinedAt: m.joinedAt,
                leftAt: m.leftAt,
              },
              initialNowIso
            ).eligible
        )
        .map((m) => m.id)
    );
  });

  const [overrideIds, setOverrideIds] = useState<Set<string>>(() => {
    if (editingExpense) {
      return new Set(
        editingExpense.participants
          .filter((p) => p.explicitInclude)
          .map((p) => p.memberId)
      );
    }
    return new Set();
  });

  const [exactSharesStr, setExactSharesStr] = useState<Record<string, string>>(
    () => {
      if (!editingExpense) return {};
      const map: Record<string, string> = {};
      for (const p of editingExpense.participants) {
        map[p.memberId] = String(
          toMajorUnits(p.shareMinor, trip.baseCurrency)
        );
      }
      return map;
    }
  );

  // Recalculate eligibility status per member whenever expenseDateStr changes
  const memberEligibilityMap = useMemo(() => {
    const map = new Map<
      string,
      ReturnType<typeof checkMemberEligibility>
    >();
    const dateVal = expenseDateStr
      ? new Date(expenseDateStr).toISOString()
      : new Date().toISOString();
    for (const m of trip.members) {
      map.set(
        m.id,
        checkMemberEligibility(
          {
            id: m.id,
            name: m.user.name,
            role: m.role,
            status: m.status,
            joinedAt: m.joinedAt,
            leftAt: m.leftAt,
          },
          dateVal
        )
      );
    }
    return map;
  }, [trip.members, expenseDateStr]);

  // When creating a new expense and date changes, auto-update default selections for newly eligible/ineligible members
  const handleDateChange = (nextDateStr: string) => {
    setExpenseDateStr(nextDateStr);
    if (!editingExpense && nextDateStr) {
      const nextIso = new Date(nextDateStr).toISOString();
      const nextSelected = new Set<string>();
      for (const m of trip.members) {
        const res = checkMemberEligibility(
          {
            id: m.id,
            name: m.user.name,
            role: m.role,
            status: m.status,
            joinedAt: m.joinedAt,
            leftAt: m.leftAt,
          },
          nextIso
        );
        if (res.eligible || overrideIds.has(m.id)) {
          nextSelected.add(m.id);
        }
      }
      setSelectedIds(nextSelected);
    }
  };

  const toggleParticipant = (memberId: string, isDefaultEligible: boolean) => {
    if (!isDefaultEligible && !isAdmin) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(memberId)) {
        next.delete(memberId);
        setOverrideIds((ov) => {
          const nov = new Set(ov);
          nov.delete(memberId);
          return nov;
        });
      } else {
        next.add(memberId);
        if (!isDefaultEligible) {
          setOverrideIds((ov) => new Set(ov).add(memberId));
        }
      }
      return next;
    });
  };

  const amountMinor = useMemo(() => {
    const num = Number(amountStr);
    if (!Number.isFinite(num) || num <= 0) return 0;
    return toMinorUnits(num, trip.baseCurrency);
  }, [amountStr, trip.baseCurrency]);

  const equalPreviewMap = useMemo(() => {
    if (splitType !== "EQUAL" || amountMinor <= 0 || selectedIds.size === 0) {
      return new Map<string, number>();
    }
    return computeEqualSplitShares(amountMinor, Array.from(selectedIds));
  }, [splitType, amountMinor, selectedIds]);

  const exactSumMinor = useMemo(() => {
    let sum = 0;
    for (const id of selectedIds) {
      const val = Number(exactSharesStr[id] || 0);
      if (Number.isFinite(val) && val >= 0) {
        sum += toMinorUnits(val, trip.baseCurrency);
      }
    }
    return sum;
  }, [selectedIds, exactSharesStr, trip.baseCurrency]);

  const handleReceiptUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/uploads", { method: "POST", body: form });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: json.error || "Upload failed", type: "error" });
        return;
      }
      setReceiptUrl(json.url);
      toast({ title: "Receipt attached", type: "success" });
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (amountMinor <= 0) {
      setError("Please enter a valid positive amount.");
      return;
    }
    if (selectedIds.size === 0) {
      setError("Select at least one participant.");
      return;
    }
    if (splitType === "EXACT" && exactSumMinor !== amountMinor) {
      setError(
        `Exact shares total ${formatMinorCurrency(
          exactSumMinor,
          trip.baseCurrency
        )} which does not match expense total ${formatMinorCurrency(
          amountMinor,
          trip.baseCurrency
        )}.`
      );
      return;
    }

    setSaving(true);
    try {
      const participants = Array.from(selectedIds).map((memberId) => {
        const elig = memberEligibilityMap.get(memberId);
        const explicitInclude =
          overrideIds.has(memberId) || (elig ? !elig.eligible : false);
        return {
          memberId,
          explicitInclude,
          ...(splitType === "EXACT"
            ? {
                shareMinor: toMinorUnits(
                  Number(exactSharesStr[memberId] || 0),
                  trip.baseCurrency
                ),
              }
            : {}),
        };
      });

      const payload = {
        title,
        amountMinor,
        category,
        expenseDate: new Date(expenseDateStr).toISOString(),
        paidByMemberId,
        splitType,
        isFixedPrepaid,
        description: description.trim() || null,
        receiptUrl,
        participants,
        ...(editingExpense
          ? { expectedExpenseVersion: editingExpense.version }
          : { expectedVersion: trip.version }),
      };

      const url = editingExpense
        ? `/api/trips/${trip.id}/expenses/${editingExpense.id}`
        : `/api/trips/${trip.id}/expenses`;

      const res = await fetch(url, {
        method: editingExpense ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not save expense.");
        return;
      }

      onTripUpdated(json.trip);
      onOpenChange(false);
      toast({
        title: editingExpense ? "Expense updated" : "Expense added!",
        description: `${title} (${formatMinorCurrency(
          amountMinor,
          trip.baseCurrency
        )})`,
        type: "success",
      });
    } catch {
      setError("Network error while saving expense.");
    } finally {
      setSaving(false);
    }
  };

  return (
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
            {error}
          </div>
        )}

        {/* Quick Category Chips */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
            Category
          </label>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.value}
                type="button"
                onClick={() => setCategory(cat.value)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  category === cat.value
                    ? "border-blue-600 bg-blue-600 text-white shadow-xs"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Expense Title *
            </label>
            <Input
              required
              placeholder="e.g. Jaipur Hotel or Scooter Rental"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Amount ({trip.baseCurrency}) *
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-2.5 font-mono text-sm font-bold text-slate-500">
                {currencyMeta.symbol}
              </span>
              <Input
                type="number"
                required
                min="0.01"
                step="any"
                className="pl-8 font-mono font-semibold"
                placeholder="0.00"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Paid By *
            </label>
            <Select
              value={paidByMemberId}
              onChange={(e) => setPaidByMemberId(e.target.value)}
            >
              {trip.members
                .filter((m) => m.status !== "REMOVED")
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.user.name}
                    {m.status === "LEFT" ? " (Left)" : ""}
                  </option>
                ))}
            </Select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Date &amp; Time *
            </label>
            <Input
              type="datetime-local"
              required
              value={expenseDateStr}
              onChange={(e) => handleDateChange(e.target.value)}
            />
          </div>
        </div>

        {/* Fixed / Prepaid & Split Type Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isFixedPrepaid}
              onChange={(e) => setIsFixedPrepaid(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            Fixed / Prepaid Booking (Hotel, Cab, Tickets)
          </label>

          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5">
            {(["EQUAL", "EXACT"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setSplitType(mode)}
                className={`rounded-lg px-3 py-1 text-xs font-bold transition cursor-pointer ${
                  splitType === mode
                    ? "bg-[#0B192C] text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {mode === "EQUAL" ? "Equal Split" : "Exact Amounts"}
              </button>
            ))}
          </div>
        </div>

        {/* Participants List with Late Joiner / Early Leaver Guards */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Split Among ({selectedIds.size} selected)
            </label>
            {splitType === "EXACT" && amountMinor > 0 && (
              <span
                className={`font-mono text-xs font-bold ${
                  exactSumMinor === amountMinor
                    ? "text-emerald-600"
                    : "text-rose-600"
                }`}
              >
                {exactSumMinor === amountMinor
                  ? "Exact match ✓"
                  : `Remaining: ${formatMinorCurrency(
                      amountMinor - exactSumMinor,
                      trip.baseCurrency
                    )}`}
              </span>
            )}
          </div>

          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {trip.members.map((m) => {
              const elig = memberEligibilityMap.get(m.id);
              const isDefaultEligible = elig?.eligible ?? true;
              const isChecked = selectedIds.has(m.id);
              const disabled = !isDefaultEligible && !isAdmin;
              const previewShare =
                splitType === "EQUAL" && isChecked
                  ? equalPreviewMap.get(m.id) ?? 0
                  : 0;

              return (
                <div
                  key={m.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition ${
                    isChecked
                      ? "border-blue-200 bg-blue-50/40"
                      : "border-slate-200 bg-white"
                  } ${disabled ? "opacity-60" : ""}`}
                >
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => toggleParticipant(m.id, isDefaultEligible)}
                    className="flex flex-1 items-center gap-2.5 text-left cursor-pointer disabled:cursor-not-allowed"
                  >
                    <div
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                        isChecked
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-slate-300 bg-white"
                      }`}
                    >
                      {isChecked && <Check className="h-3.5 w-3.5" />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold text-slate-900">
                          {m.user.name}
                        </span>
                        {m.id === paidByMemberId && (
                          <Badge variant="blue" className="text-[10px]">
                            Payer
                          </Badge>
                        )}
                        {!isDefaultEligible && elig?.reason === "LATE_JOINER" && (
                          <Badge variant="purple" className="text-[10px]">
                            <AlertTriangle className="h-2.5 w-2.5" />
                            Joined later
                          </Badge>
                        )}
                        {!isDefaultEligible && elig?.reason === "EARLY_LEAVER" && (
                          <Badge variant="amber" className="text-[10px]">
                            <AlertTriangle className="h-2.5 w-2.5" />
                            Left earlier
                          </Badge>
                        )}
                        {!isDefaultEligible && isChecked && isAdmin && (
                          <Badge variant="orange" className="text-[10px]">
                            <ShieldAlert className="h-2.5 w-2.5" />
                            Admin Override
                          </Badge>
                        )}
                      </div>
                      {!isDefaultEligible && (
                        <p className="text-[11px] text-slate-500">
                          {isAdmin
                            ? "Excluded by default — click to override & include"
                            : "Excluded by trip timeline rules"}
                        </p>
                      )}
                    </div>
                  </button>

                  {splitType === "EQUAL" ? (
                    <span className="font-mono text-xs font-bold text-slate-700 tabular-nums">
                      {isChecked
                        ? formatMinorCurrency(previewShare, trip.baseCurrency)
                        : "—"}
                    </span>
                  ) : (
                    <div className="w-28">
                      <Input
                        type="number"
                        min="0"
                        step="any"
                        disabled={!isChecked}
                        className="h-8 text-right font-mono text-xs"
                        placeholder="0"
                        value={isChecked ? exactSharesStr[m.id] ?? "" : ""}
                        onChange={(e) =>
                          setExactSharesStr((prev) => ({
                            ...prev,
                            [m.id]: e.target.value,
                          }))
                        }
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Receipt Upload & Notes */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Notes (Optional)
            </label>
            <Textarea
              className="min-h-[68px]"
              placeholder="Booking ref or bill note..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Receipt Image (Optional)
            </label>
            {receiptUrl ? (
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                <div className="flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-emerald-600" />
                  <span className="text-xs font-semibold text-slate-700">
                    Receipt attached
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setReceiptUrl(null)}
                  className="rounded-md p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <label className="flex h-[68px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100">
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4 text-blue-600" />
                )}
                {uploading ? "Uploading..." : "Upload PNG/JPG (< 1.5 MB)"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleReceiptUpload}
                />
              </label>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={saving || uploading}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {editingExpense ? "Update Expense" : "Save Expense"}
          </Button>
        </div>
      </form>
  );
}
