"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Crown,
  Loader2,
  MapPin,
  RotateCcw,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";

const PERSONAS = [
  {
    key: "aman" as const,
    name: "Aman Sharma",
    role: "Trip Admin",
    badge: "Recommended",
    desc: "Trip creator & Admin. Can close the trip, override late-joiner eligibility, and manage members.",
    icon: Crown,
    color: "bg-[#0B192C] text-white",
  },
  {
    key: "neha" as const,
    name: "Neha Kapoor",
    role: "Day 4 Late Joiner",
    badge: "Late Joiner View",
    desc: "Joined on Day 4. Automatically excluded from Day 1 Jaipur Hotel (₹9,000) & Day 2 Dinner (₹2,400).",
    icon: UserCheck,
    color: "bg-purple-600 text-white",
  },
  {
    key: "riya" as const,
    name: "Riya Verma",
    role: "Trip Member",
    badge: "Collaborator",
    desc: "Regular member who paid for Jaipur Dinner (₹2,400) and Udaipur Boat/Dinner (₹2,000).",
    icon: Users,
    color: "bg-orange-500 text-white",
  },
];

export function DemoLauncher() {
  const router = useRouter();
  const { toast } = useToast();
  const [loadingKey, setLoadingKey] = useState<string | null>(null);

  const launchDemo = async (
    persona: "aman" | "riya" | "karan" | "neha",
    action: "launch" | "reset" = "launch"
  ) => {
    const key = `${action}-${persona}`;
    setLoadingKey(key);
    try {
      const res = await fetch("/api/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, persona }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: json.error || "Could not launch demo", type: "error" });
        return;
      }
      toast({
        title:
          action === "reset"
            ? "Rajasthan Demo reset & launched!"
            : `Signed in as ${json.user.name}`,
        type: "success",
      });
      router.push(`/trips/${json.tripId}`);
      router.refresh();
    } finally {
      setLoadingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="border-blue-200 bg-gradient-to-br from-[#0B192C] via-[#12294A] to-blue-700 text-white">
        <CardContent className="p-6 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Badge className="border-orange-400/30 bg-orange-500/20 text-orange-200">
              <Sparkles className="h-3.5 w-3.5" />
              Pre-Filled Evaluator Scenario
            </Badge>
            <Button
              variant="outline"
              size="sm"
              disabled={loadingKey !== null}
              onClick={() => launchDemo("aman", "reset")}
              className="border-white/20 bg-white/10 text-white hover:bg-white/20"
            >
              {loadingKey === "reset-aman" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
              Reset Demo to Clean State
            </Button>
          </div>

          <h1 className="text-2xl font-extrabold sm:text-3xl">
            Rajasthan Trip (Day 1–6) — Interactive Demo
          </h1>
          <p className="max-w-2xl text-sm text-blue-100 leading-relaxed">
            Explore the complete end-to-end itinerary from the TripSplit
            problem statement: multi-stop route with mid-trip stop insertion
            (Ajmer), multi-modal transport (Train → Cab → Bus), late joiner
            Neha (Day 4), deterministic minor-unit balances, and smart debt
            simplification.
          </p>

          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-4 py-3 text-xs font-semibold text-white">
            <MapPin className="h-4 w-4 text-orange-400" />
            <span>Delhi</span>
            <span className="text-blue-200">→ (Train) →</span>
            <span>Jaipur</span>
            <span className="text-blue-200">→ (Cab) →</span>
            <span className="rounded-md bg-orange-500/30 px-2 py-0.5 text-orange-100">
              Ajmer (Inserted Day 3)
            </span>
            <span className="text-blue-200">→ (Cab) →</span>
            <span>Pushkar</span>
            <span className="text-blue-200">→ (Bus) →</span>
            <span>Udaipur</span>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        {PERSONAS.map((p) => {
          const Icon = p.icon;
          const busy = loadingKey === `launch-${p.key}`;
          return (
            <Card key={p.key} className="flex flex-col justify-between">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${p.color}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <Badge variant="blue">{p.badge}</Badge>
                </div>
                <CardTitle className="pt-3 text-lg">{p.name}</CardTitle>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  {p.role}
                </p>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col justify-between gap-4">
                <p className="text-sm text-slate-600">{p.desc}</p>
                <Button
                  className="w-full"
                  disabled={loadingKey !== null}
                  onClick={() => launchDemo(p.key, "launch")}
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : null}
                  Enter as {p.name.split(" ")[0]}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
