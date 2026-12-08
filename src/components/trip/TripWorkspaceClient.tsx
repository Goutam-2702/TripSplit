"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  BarChart3,
  Bot,
  Calendar,
  Compass,
  Copy,
  Edit3,
  LayoutGrid,
  Loader2,
  Lock,
  MapPin,
  Plus,
  Receipt,
  RefreshCw,
  Scale,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { RoutePlannerTab } from "@/components/trip/RoutePlannerTab";
import { ExpensesTab } from "@/components/trip/ExpensesTab";
import { AddExpenseModal } from "@/components/trip/AddExpenseModal";
import { MembersTab } from "@/components/trip/MembersTab";
import { BalancesSettlementTab } from "@/components/trip/BalancesSettlementTab";
import { AnalyticsTab } from "@/components/trip/AnalyticsTab";
import { AiAssistantPanel } from "@/components/trip/AiAssistantPanel";
import {
  formatDateShort,
  formatDateTimeShort,
  formatMinorCurrency,
  toMajorUnits,
} from "@/lib/utils";
import type {
  ExpenseDTO,
  HydratedTripDTO,
  TripMemberDTO,
} from "@/types/trip";

type TabId =
  | "overview"
  | "route"
  | "expenses"
  | "balances"
  | "members"
  | "analytics"
  | "ai";

export function TripWorkspaceClient({
  initialTrip,
  currentMember,
  currentUserId,
}: {
  initialTrip: HydratedTripDTO;
  currentMember: TripMemberDTO;
  currentUserId: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const [trip, setTrip] = useState<HydratedTripDTO>(initialTrip);
  const initialTab = (searchParams.get("tab") as TabId) || "overview";
  const [activeTab, setActiveTab] = useState<TabId>(initialTab);
  const [syncing, setSyncing] = useState(false);

  // Expense Modal state
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseDTO | null>(null);

  // Trip Settings Modal (Admin)
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editName, setEditName] = useState(trip.name);
  const [editBudget, setEditBudget] = useState(
    trip.budgetMinor !== null
      ? String(toMajorUnits(trip.budgetMinor, trip.baseCurrency))
      : ""
  );
  const [editDescription, setEditDescription] = useState(
    trip.description ?? ""
  );
  const [savingSettings, setSavingSettings] = useState(false);

  const liveMember =
    trip.members.find((m) => m.id === currentMember.id) ?? currentMember;
  const isAdmin = liveMember.role === "ADMIN";
  const canEdit = trip.status === "ACTIVE" && liveMember.status === "ACTIVE";

  const refreshTrip = useCallback(
    async (silent = false) => {
      if (!silent) setSyncing(true);
      try {
        const query = silent ? `?sinceVersion=${trip.version}` : "";
        const res = await fetch(`/api/trips/${trip.id}${query}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = await res.json();
        if (json.unchanged) return;
        if (json.trip) {
          setTrip((prev) =>
            json.trip.version !== prev.version || !silent ? json.trip : prev
          );
        }
      } finally {
        if (!silent) setSyncing(false);
      }
    },
    [trip.id, trip.version]
  );

  // Periodic background sync for multi-user collaboration
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") {
        refreshTrip(true);
      }
    }, 12000);
    return () => clearInterval(id);
  }, [refreshTrip]);

  const switchTab = (tab: TabId) => {
    setActiveTab(tab);
    router.replace(`/trips/${trip.id}?tab=${tab}`, { scroll: false });
  };

  const myBalance = trip.financials.memberBalances.find(
    (b) => b.memberId === liveMember.id
  );

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch(`/api/trips/${trip.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          budgetMajor: editBudget ? Number(editBudget) : null,
          description: editDescription.trim() || null,
          expectedVersion: trip.version,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: json.error || "Update failed", type: "error" });
        if (res.status === 409) refreshTrip(false);
        return;
      }
      setTrip(json.trip);
      setSettingsOpen(false);
      toast({ title: "Trip settings updated", type: "success" });
    } finally {
      setSavingSettings(false);
    }
  };

  const tabs: Array<{
    id: TabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "overview", label: "Overview", icon: LayoutGrid },
    { id: "route", label: `Route (${trip.stops.length})`, icon: Compass },
    {
      id: "expenses",
      label: `Expenses (${trip.expenses.length})`,
      icon: Receipt,
    },
    { id: "balances", label: "Balances & Settle", icon: Scale },
    {
      id: "members",
      label: `Members (${trip.members.filter((m) => m.status !== "REMOVED").length})`,
      icon: Users,
    },
    { id: "analytics", label: "Analytics & Report", icon: BarChart3 },
    { id: "ai", label: "AI Assistant", icon: Bot },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Trip Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B192C] via-[#13294B] to-blue-700 p-5 sm:p-7 text-white shadow-lg">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={trip.status === "ACTIVE" ? "green" : "amber"}
                className="shadow-2xs"
              >
                {trip.status === "ACTIVE" ? "Active Trip" : "Closed & Settled"}
              </Badge>
              <Badge className="border-white/20 bg-white/10 text-white">
                {liveMember.role}
              </Badge>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(trip.inviteCode);
                  toast({
                    title: `Copied code ${trip.inviteCode}`,
                    type: "success",
                  });
                }}
                className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-blue-100 hover:bg-white/20 cursor-pointer"
              >
                <Copy className="h-3 w-3" />
                {trip.inviteCode}
              </button>
              <span className="font-mono text-[11px] text-blue-200/80">
                v{trip.version}
              </span>
            </div>

            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              {trip.name}
            </h1>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-blue-100">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <MapPin className="h-4 w-4 text-orange-400" />
                {trip.stops.map((s) => s.locationName).join(" → ")}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-blue-300" />
                {formatDateShort(trip.startDate)} –{" "}
                {formatDateShort(trip.endDate)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 no-print">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refreshTrip(false)}
              disabled={syncing}
              className="border-white/20 bg-white/10 text-white hover:bg-white/20"
            >
              <RefreshCw
                className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`}
              />
              Sync
            </Button>

            {isAdmin && trip.status === "ACTIVE" && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setEditName(trip.name);
                  setEditBudget(
                    trip.budgetMinor !== null
                      ? String(toMajorUnits(trip.budgetMinor, trip.baseCurrency))
                      : ""
                  );
                  setEditDescription(trip.description ?? "");
                  setSettingsOpen(true);
                }}
                className="border-white/20 bg-white/10 text-white hover:bg-white/20"
              >
                <Edit3 className="h-4 w-4" />
                Settings
              </Button>
            )}

            {canEdit && (
              <Button
                variant="accent"
                size="md"
                onClick={() => {
                  setEditingExpense(null);
                  setExpenseModalOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Add Expense
              </Button>
            )}
          </div>
        </div>

        {trip.status === "CLOSED" && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-amber-300/30 bg-amber-500/15 px-3.5 py-2 text-xs font-medium text-amber-100">
            <Lock className="h-4 w-4 shrink-0" />
            This trip is closed. The route and expense ledger are locked while
            settlements and final analytics remain active.
          </div>
        )}
      </div>

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Trip workspace sections"
        className="flex gap-1.5 overflow-x-auto pb-1 no-print"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition cursor-pointer ${
                active
                  ? "bg-[#0B192C] text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Active Tab Content */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          {/* Quick Metrics */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Total Expenditure
                </p>
                <p className="mt-1.5 font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
                  {formatMinorCurrency(
                    trip.financials.totalTripCostMinor,
                    trip.baseCurrency
                  )}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {trip.expenses.length} recorded expenses
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Your Net Balance
                </p>
                <p
                  className={`mt-1.5 font-mono text-2xl font-extrabold tabular-nums ${
                    (myBalance?.netBalanceMinor ?? 0) > 0
                      ? "text-emerald-600"
                      : (myBalance?.netBalanceMinor ?? 0) < 0
                        ? "text-rose-600"
                        : "text-slate-700"
                  }`}
                >
                  {(myBalance?.netBalanceMinor ?? 0) === 0
                    ? "Settled"
                    : formatMinorCurrency(
                        myBalance?.netBalanceMinor ?? 0,
                        trip.baseCurrency,
                        { showSign: true }
                      )}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Paid{" "}
                  {formatMinorCurrency(
                    myBalance?.totalPaidMinor ?? 0,
                    trip.baseCurrency
                  )}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Planned Stops
                </p>
                <p className="mt-1.5 text-2xl font-extrabold text-slate-900">
                  {trip.stops.length} Stops
                </p>
                <p className="mt-1 truncate text-xs text-slate-500">
                  {trip.segments.length} multi-modal travel legs
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Simplified Transfers
                </p>
                <p className="mt-1.5 text-2xl font-extrabold text-slate-900">
                  {trip.settlements.length} Payment
                  {trip.settlements.length === 1 ? "" : "s"}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {trip.settlements.filter((s) => s.status === "PAID").length}{" "}
                  marked as paid
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left: Description + Balance Snapshot */}
            <div className="space-y-6 lg:col-span-7">
              {trip.description && (
                <Card>
                  <CardHeader>
                    <CardTitle>Trip Brief</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm leading-relaxed text-slate-600">
                      {trip.description}
                    </p>
                  </CardContent>
                </Card>
              )}

              <Card>
                <CardHeader className="flex-row items-center justify-between">
                  <CardTitle>Member Net Balances</CardTitle>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => switchTab("balances")}
                  >
                    View Settlement Plan
                  </Button>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {trip.financials.memberBalances.map((b) => (
                    <div
                      key={b.memberId}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5"
                    >
                      <div>
                        <span className="text-sm font-bold text-slate-900">
                          {b.name}
                        </span>
                        <span className="ml-2 text-xs text-slate-500">
                          (Paid{" "}
                          {formatMinorCurrency(
                            b.totalPaidMinor,
                            trip.baseCurrency
                          )}
                          )
                        </span>
                      </div>
                      <span
                        className={`font-mono text-sm font-extrabold tabular-nums ${
                          b.netBalanceMinor > 0
                            ? "text-emerald-600"
                            : b.netBalanceMinor < 0
                              ? "text-rose-600"
                              : "text-slate-500"
                        }`}
                      >
                        {b.netBalanceMinor === 0
                          ? formatMinorCurrency(0, trip.baseCurrency)
                          : formatMinorCurrency(
                              b.netBalanceMinor,
                              trip.baseCurrency,
                              { showSign: true }
                            )}
                      </span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>

            {/* Right: Activity Feed */}
            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-blue-600" />
                  Recent Activity Feed
                </CardTitle>
              </CardHeader>
              <CardContent>
                {trip.activityLogs.length === 0 ? (
                  <p className="text-sm text-slate-500">No activity yet.</p>
                ) : (
                  <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                    {trip.activityLogs.map((log) => (
                      <div
                        key={log.id}
                        className="border-l-2 border-blue-200 pl-3 py-0.5"
                      >
                        <p className="text-xs font-medium text-slate-800">
                          {log.summary}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {formatDateTimeShort(log.createdAt)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {activeTab === "route" && (
        <RoutePlannerTab
          trip={trip}
          canEdit={canEdit}
          onTripUpdated={setTrip}
        />
      )}

      {activeTab === "expenses" && (
        <ExpensesTab
          trip={trip}
          currentUserId={currentUserId}
          isAdmin={isAdmin}
          canEdit={canEdit}
          onAddExpense={() => {
            setEditingExpense(null);
            setExpenseModalOpen(true);
          }}
          onEditExpense={(exp) => {
            setEditingExpense(exp);
            setExpenseModalOpen(true);
          }}
          onTripUpdated={setTrip}
        />
      )}

      {activeTab === "balances" && (
        <BalancesSettlementTab
          trip={trip}
          currentMemberId={liveMember.id}
          isAdmin={isAdmin}
          onTripUpdated={setTrip}
        />
      )}

      {activeTab === "members" && (
        <MembersTab
          trip={trip}
          currentUserId={currentUserId}
          isAdmin={isAdmin}
          onTripUpdated={setTrip}
        />
      )}

      {activeTab === "analytics" && <AnalyticsTab trip={trip} />}

      {activeTab === "ai" && (
        <AiAssistantPanel
          tripId={trip.id}
          tripName={trip.name}
          stopsPreview={trip.stops.map((s) => s.locationName)}
          isAuthenticated={true}
          showFullPlanner={false}
        />
      )}

      {/* Add / Edit Expense Modal */}
      <AddExpenseModal
        open={expenseModalOpen}
        onOpenChange={setExpenseModalOpen}
        trip={trip}
        currentMemberId={liveMember.id}
        isAdmin={isAdmin}
        editingExpense={editingExpense}
        onTripUpdated={setTrip}
      />

      {/* Trip Settings Modal (Admin) */}
      <Modal
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        title="Trip Settings"
        description="Update trip name, group budget, or overview notes."
      >
        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Trip Name
            </label>
            <Input
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Total Group Budget ({trip.baseCurrency})
            </label>
            <Input
              type="number"
              min="0"
              placeholder="Optional"
              value={editBudget}
              onChange={(e) => setEditBudget(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Description
            </label>
            <Textarea
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSettingsOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={savingSettings}>
              {savingSettings && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
