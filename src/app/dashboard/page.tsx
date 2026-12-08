import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  Calendar,
  MapPin,
  Plus,
  Sparkles,
  Ticket,
  Users,
  Wallet,
} from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { computeTripFinancials } from "@/lib/finance/engine";
import { formatDateShort, formatMinorCurrency } from "@/lib/utils";
import { Navbar } from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?next=/dashboard");
  }

  const memberships = await prisma.tripMember.findMany({
    where: { userId: user.id, status: { not: "REMOVED" } },
    include: {
      trip: {
        include: {
          members: {
            include: { user: { select: { name: true } } },
          },
          stops: { orderBy: { orderIndex: "asc" } },
          expenses: { include: { participants: true } },
        },
      },
    },
    orderBy: { trip: { updatedAt: "desc" } },
  });

  const tripSummaries = memberships.map((m) => {
    const t = m.trip;
    const financials = computeTripFinancials(
      t.members.map((tm) => ({
        id: tm.id,
        name: tm.user.name,
        role: tm.role,
        status: tm.status,
        joinedAt: tm.joinedAt,
        leftAt: tm.leftAt,
      })),
      t.expenses.map((e) => ({
        id: e.id,
        amountMinor: e.amountMinor,
        category: e.category,
        expenseDate: e.expenseDate,
        paidByMemberId: e.paidByMemberId,
        participants: e.participants,
      })),
      { budgetMinor: t.budgetMinor }
    );
    const myBal = financials.memberBalances.find((b) => b.memberId === m.id);
    return {
      trip: t,
      myRole: m.role,
      myStatus: m.status,
      activeMembers: t.members.filter((x) => x.status === "ACTIVE").length,
      totalCostMinor: financials.totalTripCostMinor,
      myNetMinor: myBal?.netBalanceMinor ?? 0,
    };
  });

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar user={user} />

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Welcome, {user.name.split(" ")[0]}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage your group routes, shared expenses, and instant settlements.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="outline" asChild>
              <Link href="/join">
                <Ticket className="h-4 w-4 text-blue-600" />
                Join Trip
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/demo">
                <Sparkles className="h-4 w-4 text-orange-500" />
                Rajasthan Demo
              </Link>
            </Button>
            <Button variant="primary" asChild>
              <Link href="/trips/new">
                <Plus className="h-4 w-4" />
                Create Trip
              </Link>
            </Button>
          </div>
        </div>

        {/* Trips Grid */}
        {tripSummaries.length === 0 ? (
          <Card className="mt-8 border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-16 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <MapPin className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-lg font-bold text-slate-900">
                No trips yet
              </h2>
              <p className="mt-1 max-w-md text-sm text-slate-500">
                Create your first multi-stop group trip, join a friend&apos;s
                trip using an invite code, or explore the pre-filled Rajasthan
                demo.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Button asChild>
                  <Link href="/trips/new">
                    <Plus className="h-4 w-4" />
                    Create Your First Trip
                  </Link>
                </Button>
                <Button variant="accent" asChild>
                  <Link href="/demo">
                    <Sparkles className="h-4 w-4" />
                    Open Rajasthan Demo
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {tripSummaries.map(
              ({ trip, myRole, myStatus, activeMembers, totalCostMinor, myNetMinor }) => (
                <Link
                  key={trip.id}
                  href={`/trips/${trip.id}`}
                  className="group block"
                >
                  <Card className="h-full overflow-hidden transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-blue-300 group-hover:shadow-md">
                    <div className="relative h-28 bg-gradient-to-br from-[#0B192C] via-[#17335C] to-blue-600 p-5 text-white">
                      {trip.coverImage && (
                        <img
                          src={trip.coverImage}
                          alt={trip.name}
                          className="absolute inset-0 h-full w-full object-cover opacity-35"
                        />
                      )}
                      <div className="relative flex items-start justify-between gap-2">
                        <Badge
                          variant={trip.status === "ACTIVE" ? "green" : "navy"}
                          className="shadow-2xs"
                        >
                          {trip.status === "ACTIVE" ? "Active Trip" : "Closed"}
                        </Badge>
                        <Badge className="border-white/25 bg-white/15 text-white">
                          {myRole}
                          {myStatus === "LEFT" ? " · Left" : ""}
                        </Badge>
                      </div>
                      <h2 className="relative mt-3 truncate text-lg font-extrabold">
                        {trip.name}
                      </h2>
                    </div>

                    <CardContent className="pt-4 space-y-4">
                      {/* Route chain */}
                      <div className="flex items-center gap-1.5 overflow-hidden text-xs font-semibold text-slate-600">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-orange-500" />
                        <span className="truncate">
                          {trip.stops.map((s) => s.locationName).join(" → ") ||
                            `${trip.origin} → ${trip.destination}`}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          {formatDateShort(trip.startDate)}
                        </span>
                        <span className="flex items-center gap-1">
                          <Users className="h-3.5 w-3.5" />
                          {activeMembers} active
                        </span>
                      </div>

                      <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                            Total Spend
                          </p>
                          <p className="font-mono text-base font-bold text-slate-900 tabular-nums">
                            {formatMinorCurrency(totalCostMinor, trip.baseCurrency)}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                            Your Net
                          </p>
                          <p
                            className={`font-mono text-base font-bold tabular-nums ${
                              myNetMinor > 0
                                ? "text-emerald-600"
                                : myNetMinor < 0
                                  ? "text-rose-600"
                                  : "text-slate-600"
                            }`}
                          >
                            {myNetMinor === 0
                              ? "Settled"
                              : formatMinorCurrency(myNetMinor, trip.baseCurrency, {
                                  showSign: true,
                                })}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs font-semibold text-blue-600">
                        <span className="flex items-center gap-1 font-mono text-slate-400">
                          <Wallet className="h-3.5 w-3.5" />
                          {trip.inviteCode}
                        </span>
                        <span className="inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                          Open Workspace <ArrowRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              )
            )}
          </div>
        )}
      </main>
    </div>
  );
}
