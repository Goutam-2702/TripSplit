"use client";

import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Award,
  Calendar,
  Download,
  PieChart as PieChartIcon,
  Printer,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatMinorCurrency, toMajorUnits } from "@/lib/utils";
import type { HydratedTripDTO } from "@/types/trip";

const PIE_COLORS = [
  "#2563EB",
  "#F97316",
  "#0D9488",
  "#7C3AED",
  "#D97706",
  "#64748B",
];

export function AnalyticsTab({ trip }: { trip: HydratedTripDTO }) {
  const { financials, baseCurrency } = trip;

  const categoryData = financials.categoryTotals.map((c) => ({
    name: c.category,
    value: toMajorUnits(c.totalMinor, baseCurrency),
    minor: c.totalMinor,
    percentage: c.percentage,
  }));

  const dailyData = financials.dailyTotals.map((d) => ({
    day: d.label,
    spend: toMajorUnits(d.totalMinor, baseCurrency),
    minor: d.totalMinor,
  }));

  const memberCompareData = financials.memberBalances.map((m) => ({
    name: m.name.split(" ")[0],
    Paid: toMajorUnits(m.totalPaidMinor, baseCurrency),
    Consumed: toMajorUnits(m.totalConsumedMinor, baseCurrency),
  }));

  const budgetPct = financials.insights.budgetUtilizationPct;

  return (
    <div className="space-y-6">
      {/* Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Trip Insights &amp; Financial Report
          </h2>
          <p className="text-sm text-slate-500">
            Visual breakdown of categories, daily spend, and paid vs. actual
            consumption.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Print / Save PDF
          </Button>
          <Button variant="primary" size="sm" asChild>
            <a href={`/api/trips/${trip.id}/export`}>
              <Download className="h-4 w-4" />
              Export CSV
            </a>
          </Button>
        </div>
      </div>

      {/* Smart Trip Insights KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-400">
              <span>Most Expensive Day</span>
              <Calendar className="h-4 w-4 text-blue-600" />
            </div>
            <p className="mt-2 text-lg font-extrabold text-slate-900">
              {financials.insights.mostExpensiveDay?.label ?? "—"}
            </p>
            <p className="font-mono text-xs font-semibold text-blue-600">
              {financials.insights.mostExpensiveDay
                ? formatMinorCurrency(
                    financials.insights.mostExpensiveDay.totalMinor,
                    baseCurrency
                  )
                : "No expenses yet"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-400">
              <span>Top Category</span>
              <PieChartIcon className="h-4 w-4 text-orange-500" />
            </div>
            <p className="mt-2 text-lg font-extrabold text-slate-900">
              {financials.insights.highestCategory?.category ?? "—"}
            </p>
            <p className="font-mono text-xs font-semibold text-orange-600">
              {financials.insights.highestCategory
                ? `${formatMinorCurrency(
                    financials.insights.highestCategory.totalMinor,
                    baseCurrency
                  )} (${financials.insights.highestCategory.percentage}%)`
                : "No data"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-400">
              <span>Top Contributor</span>
              <Award className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 truncate text-lg font-extrabold text-slate-900">
              {financials.insights.topPayer?.name ?? "—"}
            </p>
            <p className="font-mono text-xs font-semibold text-emerald-600">
              {financials.insights.topPayer
                ? `Paid ${formatMinorCurrency(
                    financials.insights.topPayer.totalPaidMinor,
                    baseCurrency
                  )}`
                : "No payments yet"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-400">
              <span>Avg Cost / Member</span>
              <Wallet className="h-4 w-4 text-purple-600" />
            </div>
            <p className="mt-2 font-mono text-lg font-extrabold text-slate-900 tabular-nums">
              {formatMinorCurrency(
                financials.averagePerMemberMinor,
                baseCurrency
              )}
            </p>
            <p className="text-xs text-slate-500">
              Across {financials.expenseCount} expense
              {financials.expenseCount === 1 ? "" : "s"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Budget Progress Bar (if set) */}
      {trip.budgetMinor !== null && trip.budgetMinor > 0 && (
        <Card>
          <CardContent className="pt-5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-blue-600" />
                <span className="text-sm font-bold text-slate-900">
                  Trip Budget Utilization
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono text-xs font-bold">
                <span>
                  {formatMinorCurrency(
                    financials.totalTripCostMinor,
                    baseCurrency
                  )}{" "}
                  / {formatMinorCurrency(trip.budgetMinor, baseCurrency)}
                </span>
                <Badge
                  variant={
                    (budgetPct ?? 0) > 100
                      ? "rose"
                      : (budgetPct ?? 0) > 85
                        ? "amber"
                        : "green"
                  }
                >
                  {budgetPct}%
                </Badge>
              </div>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all ${
                  (budgetPct ?? 0) > 100
                    ? "bg-rose-500"
                    : (budgetPct ?? 0) > 85
                      ? "bg-amber-500"
                      : "bg-blue-600"
                }`}
                style={{ width: `${Math.min(100, budgetPct ?? 0)}%` }}
              />
            </div>
          </CardContent>
        </Card>
      )}

      {trip.expenses.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-14 text-center text-sm text-slate-500">
            Add expenses to unlock interactive category, daily trend, and
            per-person comparison charts.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Category Breakdown Donut */}
          <Card>
            <CardHeader>
              <CardTitle>Category Breakdown</CardTitle>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={90}
                    paddingAngle={3}
                  >
                    {categoryData.map((_, idx) => (
                      <Cell
                        key={idx}
                        fill={PIE_COLORS[idx % PIE_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: unknown, _name: unknown, item: { payload?: { minor?: number; percentage?: number } }) => [
                      item?.payload?.minor !== undefined
                        ? `${formatMinorCurrency(
                            item.payload.minor,
                            baseCurrency
                          )} (${item.payload.percentage}%)`
                        : String(value),
                      "Spend",
                    ]}
                  />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Daily Spending Trend */}
          <Card>
            <CardHeader>
              <CardTitle>Day-wise Spending Trend</CardTitle>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip
                    formatter={(value: unknown, _name: unknown, item: { payload?: { minor?: number } }) => [
                      item?.payload?.minor !== undefined
                        ? formatMinorCurrency(item.payload.minor, baseCurrency)
                        : String(value),
                      "Daily Spend",
                    ]}
                  />
                  <Bar dataKey="spend" fill="#2563EB" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Paid vs Consumed Comparison */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Paid vs. Actual Consumption per Member</CardTitle>
            </CardHeader>
            <CardContent className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={memberCompareData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Bar
                    dataKey="Paid"
                    fill="#0B192C"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="Consumed"
                    fill="#F97316"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
