import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  MapPin,
  PieChart,
  Receipt,
  ShieldCheck,
  Sparkles,
  Train,
  Car,
  Bus,
  UserCheck,
  Wallet,
} from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { Navbar } from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default async function LandingPage() {
  const user = await getCurrentUser();

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar user={user} />

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-[#0B192C] text-white">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(37,99,235,0.35),_transparent_55%),radial-gradient(ellipse_at_bottom_left,_rgba(249,115,22,0.2),_transparent_50%)]" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-24">
          <div className="lg:col-span-6 space-y-6">
            <Badge className="border-blue-400/30 bg-blue-500/15 text-blue-200 px-3 py-1">
              <Sparkles className="h-3.5 w-3.5 text-orange-400" />
              Built for Multi-Stop Group Adventures
            </Badge>

            <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl leading-[1.08]">
              Plan every stop.{" "}
              <span className="text-blue-400">Split every rupee</span>{" "}
              fairly.
            </h1>

            <p className="max-w-xl text-base sm:text-lg text-slate-300 leading-relaxed">
              TripSplit combines collaborative multi-stop route planning,
              smart late-joiner &amp; early-leaver expense rules, and a
              deterministic minor-unit settlement engine so nobody spends hours
              untangling group math.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button size="lg" variant="accent" asChild>
                <Link href="/demo">
                  <Sparkles className="h-4 w-4" />
                  Try Rajasthan Live Demo
                </Link>
              </Button>
              {user ? (
                <Button
                  size="lg"
                  variant="outline"
                  className="border-white/20 bg-white/10 text-white hover:bg-white/20"
                  asChild
                >
                  <Link href="/dashboard">
                    Open Dashboard
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              ) : (
                <Button
                  size="lg"
                  variant="outline"
                  className="border-white/20 bg-white/10 text-white hover:bg-white/20"
                  asChild
                >
                  <Link href="/register">
                    Create Free Account
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-4 border-t border-white/10 pt-6 text-xs sm:text-sm text-slate-300">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>Exact paise math</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>Late-joiner aware</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>Min-tx settlement</span>
              </div>
            </div>
          </div>

          {/* Interactive Preview Mockup Card */}
          <div className="lg:col-span-6">
            <div className="rounded-3xl border border-white/15 bg-white/95 p-5 sm:p-6 text-slate-900 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-600">
                    Live Trip Snapshot
                  </span>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    Rajasthan Trip (Day 1–6)
                  </h2>
                </div>
                <Badge variant="green">4 Members · ₹15,200</Badge>
              </div>

              {/* Mini Route */}
              <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-slate-50 p-3.5 text-xs font-semibold text-slate-700">
                <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 shadow-2xs">
                  <MapPin className="h-3.5 w-3.5 text-blue-600" /> Delhi
                </span>
                <span className="inline-flex items-center gap-1 text-slate-400">
                  <Train className="h-3.5 w-3.5 text-blue-600" /> →
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 shadow-2xs">
                  Jaipur
                </span>
                <span className="inline-flex items-center gap-1 text-slate-400">
                  <Car className="h-3.5 w-3.5 text-orange-500" /> →
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1 text-orange-700">
                  Ajmer (Day 3)
                </span>
                <span className="text-slate-400">→</span>
                <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 shadow-2xs">
                  Pushkar
                </span>
                <span className="inline-flex items-center gap-1 text-slate-400">
                  <Bus className="h-3.5 w-3.5 text-emerald-600" /> →
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 shadow-2xs">
                  Udaipur
                </span>
              </div>

              {/* Late Joiner Rule Showcase */}
              <div className="mt-4 rounded-2xl border border-purple-200 bg-purple-50/70 p-3.5">
                <div className="flex items-center justify-between text-xs font-bold text-purple-900">
                  <span className="flex items-center gap-1.5">
                    <UserCheck className="h-4 w-4 text-purple-600" />
                    Neha joined on Day 4
                  </span>
                  <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[11px]">
                    Smart Eligibility
                  </span>
                </div>
                <p className="mt-1 text-xs text-purple-800">
                  Auto-excluded from Day 1 Jaipur Hotel (₹9,000) &amp; Day 2
                  Dinner (₹2,400). Included in Day 4 Scooter Rental (₹1,200 →
                  ₹300 share).
                </p>
              </div>

              {/* Live Net Balances */}
              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  { name: "Aman", net: "+₹4,800", positive: true },
                  { name: "Riya", net: "-₹400", positive: false },
                  { name: "Karan", net: "-₹3,600", positive: false },
                  { name: "Neha", net: "-₹800", positive: false },
                ].map((b) => (
                  <div
                    key={b.name}
                    className="rounded-xl border border-slate-100 bg-slate-50/80 p-2.5 text-center"
                  >
                    <p className="text-xs font-semibold text-slate-500">
                      {b.name}
                    </p>
                    <p
                      className={`mt-0.5 font-mono text-sm font-bold tabular-nums ${
                        b.positive ? "text-emerald-600" : "text-rose-600"
                      }`}
                    >
                      {b.net}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Capabilities */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <Badge variant="blue">Everything a Group Trip Needs</Badge>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Built for real-world itineraries, not toy calculators
          </h2>
          <p className="mt-3 text-slate-600">
            Every edge case from the road — mid-trip route changes, partial
            participation, late joiners, early leavers, and circular debts —
            handled deterministically.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: Compass,
              color: "bg-blue-50 text-blue-600",
              title: "Multi-Stop Route & Map",
              desc: "Add unlimited stops, insert cities mid-route, reorder stops, and pick Car, Train, Bus, Flight, Bike, or Walking per leg on an interactive Leaflet map.",
            },
            {
              icon: UserCheck,
              color: "bg-purple-50 text-purple-600",
              title: "Late Joiners & Early Leavers",
              desc: "Join and departure timestamps automatically control expense eligibility—with explicit Trip Admin overrides for prepaid bookings.",
            },
            {
              icon: Receipt,
              color: "bg-orange-50 text-orange-600",
              title: "Equal & Exact Splits + Receipts",
              desc: "Split evenly with exact paise rounding or enter custom shares. Attach receipt photos and flag fixed/prepaid costs upfront.",
            },
            {
              icon: Wallet,
              color: "bg-emerald-50 text-emerald-600",
              title: "Debt Simplification Engine",
              desc: "Eliminates circular debts (A→B→C→A) and minimizes total payment transfers using integer minor-unit arithmetic.",
            },
            {
              icon: PieChart,
              color: "bg-sky-50 text-sky-600",
              title: "End-of-Trip Analytics & Export",
              desc: "Category breakdown, daily spend trends, paid vs. consumed comparison, budget utilization, and 1-click CSV or printable PDF reports.",
            },
            {
              icon: ShieldCheck,
              color: "bg-slate-100 text-slate-700",
              title: "Role-Based Access & Concurrency",
              desc: "Server-enforced Trip Admin & Member permissions plus optimistic version checks so simultaneous collaborator edits never overwrite data.",
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs transition hover:shadow-md"
              >
                <div
                  className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${feat.color}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-slate-900">
                  {feat.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {feat.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      <footer className="mt-auto border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        TripSplit · Collaborative Group Trip Planner &amp; Smart Expense Settlement
      </footer>
    </div>
  );
}
