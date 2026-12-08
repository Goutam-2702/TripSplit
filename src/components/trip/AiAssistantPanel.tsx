"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bot,
  Compass,
  Loader2,
  MapPin,
  PiggyBank,
  Plus,
  Send,
  Sparkles,
  Utensils,
  Wand2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import type { GeneratedTripPlan } from "@/lib/ai/groq-planner";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  source?: "groq" | "deterministic-fallback";
}

export function AiAssistantPanel({
  tripId,
  tripName,
  stopsPreview = [],
  isAuthenticated = true,
  showFullPlanner = true,
}: {
  tripId?: string;
  tripName?: string;
  stopsPreview?: string[];
  isAuthenticated?: boolean;
  showFullPlanner?: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content: tripName
        ? `Hi! I'm **TripSplit AI**. Ask me anything about **${tripName}** (${stopsPreview.join(
            " → "
          )}) — route doubts, best places to visit, local food, or how to optimize your group's spending!`
        : "Hi! I'm **TripSplit AI**. Ask me any route doubt, discover interesting places along your path, ask how to cut group travel costs, or generate a full multi-stop trip plan on the left!",
    },
  ]);
  const [question, setQuestion] = useState("");
  const [chatLoading, setChatLoading] = useState(false);

  // Full Trip Plan Generator state
  const [origin, setOrigin] = useState("Delhi");
  const [destination, setDestination] = useState("Manali");
  const [days, setDays] = useState("5");
  const [travelers, setTravelers] = useState("4");
  const [budgetInr, setBudgetInr] = useState("24000");
  const [style, setStyle] = useState<
    "Backpacker" | "Balanced" | "Comfort" | "Adventure"
  >("Balanced");
  const [interests, setInterests] = useState(
    "Scenic viewpoints, cafes, local food, budget-friendly transport"
  );
  const [planLoading, setPlanLoading] = useState(false);
  const [plan, setPlan] = useState<GeneratedTripPlan | null>(null);
  const [creatingTrip, setCreatingTrip] = useState(false);

  const quickPrompts = tripName
    ? [
        "How can we optimize and cut our trip spending by 20%?",
        "What are the best hidden places & local food along our stops?",
        "Is train, bus, or shared cab most cost-effective for our route?",
        "Any travel timing or safety tips for this itinerary?",
      ]
    : [
        "How can 4 friends cut costs on a 5-day Rajasthan or Himachal trip?",
        "Best stopovers & food spots between Delhi and Udaipur?",
        "When is Train 3A cheaper/better than Flight or Road Cab?",
      ];

  const sendQuestion = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || chatLoading) return;

    const nextHistory: ChatMessage[] = [
      ...messages,
      { role: "user", content: trimmed },
    ];
    setMessages(nextHistory);
    setQuestion("");
    setChatLoading(true);

    try {
      const res = await fetch("/api/ai/trip-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "chat",
          question: trimmed,
          tripId,
          history: nextHistory
            .slice(-6)
            .map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: json.error || "AI request failed", type: "error" });
        return;
      }
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: json.reply, source: json.source },
      ]);
    } catch {
      toast({ title: "Network error contacting AI assistant", type: "error" });
    } finally {
      setChatLoading(false);
    }
  };

  const handleGeneratePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlanLoading(true);
    try {
      const res = await fetch("/api/ai/trip-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "plan",
          origin,
          destination,
          days: Number(days) || 5,
          travelers: Number(travelers) || 4,
          budgetInr: budgetInr ? Number(budgetInr) : null,
          style,
          interests,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: json.error || "Could not generate plan", type: "error" });
        return;
      }
      setPlan(json.plan);
      toast({
        title: "AI Trip Plan Ready!",
        description: `${json.plan.stops.length} stops generated for ${json.plan.tripName}`,
        type: "success",
      });
    } finally {
      setPlanLoading(false);
    }
  };

  const handleCreateTripFromPlan = async () => {
    if (!plan) return;
    if (!isAuthenticated) {
      toast({
        title: "Sign in to save this trip",
        description: "Redirecting to sign in...",
        type: "info",
      });
      router.push("/login?next=/ai-planner");
      return;
    }

    setCreatingTrip(true);
    try {
      const start = new Date(Date.now() + 3 * 86400_000);
      const numDays = Math.max(1, Number(days) || 5);
      const end = new Date(start.getTime() + numDays * 86400_000);
      const middleStops = plan.stops.slice(1, -1);

      const res = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: plan.tripName,
          origin: plan.origin,
          destination: plan.destination,
          startDate: start.toISOString(),
          endDate: end.toISOString(),
          baseCurrency: "INR",
          budgetMajor: plan.estimatedBudgetInr,
          initialTravelMode:
            plan.stops[plan.stops.length - 1]?.travelModeFromPrev ?? "TRAIN",
          description: plan.summary,
          stoppages: middleStops.map((s) => ({
            locationName: s.locationName,
            travelModeFromPrev: s.travelModeFromPrev,
            notes: s.notes,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: json.error || "Could not create trip", type: "error" });
        return;
      }
      toast({ title: "Trip created from AI plan!", type: "success" });
      router.push(`/trips/${json.trip.id}`);
      router.refresh();
    } finally {
      setCreatingTrip(false);
    }
  };

  return (
    <div
      className={`grid gap-6 ${showFullPlanner ? "lg:grid-cols-12" : "grid-cols-1"}`}
    >
      {/* Left: Full AI Trip Planner */}
      {showFullPlanner && (
        <div className="space-y-6 lg:col-span-6">
          <Card className="border-blue-200">
            <CardHeader className="border-b border-slate-100">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Wand2 className="h-5 w-5 text-blue-600" />
                Full AI Trip Planner (Groq Llama 3.3)
              </CardTitle>
              <p className="text-xs text-slate-500">
                Describe your destination, days, and budget — AI builds a
                complete multi-stop route, attractions, food picks, and
                money-saving plan you can launch in 1 click.
              </p>
            </CardHeader>

            <CardContent className="pt-5">
              <form onSubmit={handleGeneratePlan} className="space-y-3.5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Origin *
                    </label>
                    <Input
                      required
                      value={origin}
                      onChange={(e) => setOrigin(e.target.value)}
                      placeholder="e.g. Delhi"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Destination *
                    </label>
                    <Input
                      required
                      value={destination}
                      onChange={(e) => setDestination(e.target.value)}
                      placeholder="e.g. Manali"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Days
                    </label>
                    <Input
                      type="number"
                      min="1"
                      max="21"
                      value={days}
                      onChange={(e) => setDays(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Travelers
                    </label>
                    <Input
                      type="number"
                      min="1"
                      max="30"
                      value={travelers}
                      onChange={(e) => setTravelers(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Budget (₹)
                    </label>
                    <Input
                      type="number"
                      min="500"
                      value={budgetInr}
                      onChange={(e) => setBudgetInr(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Travel Style
                    </label>
                    <Select
                      value={style}
                      onChange={(e) =>
                        setStyle(e.target.value as typeof style)
                      }
                    >
                      <option value="Backpacker">Backpacker (Lowest Cost)</option>
                      <option value="Balanced">Balanced (Smart Value)</option>
                      <option value="Adventure">Adventure &amp; Roadtrip</option>
                      <option value="Comfort">Comfort</option>
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Interests
                    </label>
                    <Input
                      value={interests}
                      onChange={(e) => setInterests(e.target.value)}
                      placeholder="Beaches, forts, street food..."
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  disabled={planLoading}
                >
                  {planLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  Generate Complete AI Trip Plan
                </Button>
              </form>
            </CardContent>
          </Card>

          {plan && (
            <Card className="border-emerald-200 bg-white">
              <CardHeader className="border-b border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <Badge
                      variant={plan.source === "groq" ? "green" : "amber"}
                    >
                      {plan.source === "groq"
                        ? "Generated by Groq AI"
                        : "Offline Smart Plan"}
                    </Badge>
                    <CardTitle className="mt-2 text-lg">
                      {plan.tripName}
                    </CardTitle>
                  </div>
                  <Button
                    variant="accent"
                    size="sm"
                    disabled={creatingTrip}
                    onClick={handleCreateTripFromPlan}
                  >
                    {creatingTrip ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                    Create Trip From Plan
                  </Button>
                </div>
                <p className="text-xs text-slate-600 mt-1">{plan.summary}</p>
              </CardHeader>

              <CardContent className="pt-4 space-y-4">
                {/* Stops */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Recommended Multi-Stop Route
                  </h4>
                  {plan.stops.map((s, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-bold text-slate-900 text-sm">
                          <MapPin className="h-4 w-4 text-blue-600" />
                          #{idx + 1} {s.locationName}
                        </span>
                        {idx > 0 && (
                          <Badge variant="blue" className="text-[10px]">
                            Via {s.travelModeFromPrev.replace("_", "/")}
                          </Badge>
                        )}
                      </div>
                      {s.notes && (
                        <p className="text-xs text-slate-600">{s.notes}</p>
                      )}
                      {s.interestingPlaces.length > 0 && (
                        <p className="flex flex-wrap items-center gap-1 text-[11px] text-blue-800">
                          <Compass className="h-3 w-3 text-blue-600" />
                          <strong>Places:</strong>{" "}
                          {s.interestingPlaces.join(", ")}
                        </p>
                      )}
                      {s.localFood.length > 0 && (
                        <p className="flex flex-wrap items-center gap-1 text-[11px] text-orange-800">
                          <Utensils className="h-3 w-3 text-orange-600" />
                          <strong>Food:</strong> {s.localFood.join(", ")}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                {/* Day-by-Day */}
                {plan.dayByDay.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Day-by-Day Schedule
                    </h4>
                    {plan.dayByDay.map((d) => (
                      <div
                        key={d.day}
                        className="rounded-xl border border-slate-100 bg-white px-3 py-2 text-xs"
                      >
                        <div className="flex items-center justify-between font-bold text-slate-800">
                          <span>
                            Day {d.day}: {d.title}
                          </span>
                          {d.estimatedGroupSpendInr > 0 && (
                            <span className="font-mono text-emerald-700">
                              ~₹{d.estimatedGroupSpendInr.toLocaleString("en-IN")}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-slate-500">
                          {d.activities.join(" · ")}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Cost Optimization Tips */}
                {plan.costOptimizationTips.length > 0 && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 space-y-1">
                    <h4 className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                      <PiggyBank className="h-4 w-4 text-emerald-600" />
                      AI Money Optimization Tips
                    </h4>
                    <ul className="list-disc pl-4 text-xs text-emerald-800 space-y-1">
                      {plan.costOptimizationTips.map((tip, i) => (
                        <li key={i}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Right / Full: Interactive AI Route & Spend Optimization Chat */}
      <Card
        className={`flex flex-col ${showFullPlanner ? "lg:col-span-6" : ""} min-h-[540px] max-h-[760px]`}
      >
        <CardHeader className="border-b border-slate-100">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-lg">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#0B192C] to-blue-600 text-white">
                <Bot className="h-4 w-4" />
              </div>
              Ask TripSplit AI (Route, Places &amp; Budget)
            </CardTitle>
            <Badge variant="purple">Groq Advisory</Badge>
          </div>
          <p className="text-xs text-slate-500">
            Ask doubts about routes, interesting places, or money optimization.
            (Expense splitting &amp; settlements always run on deterministic
            code.)
          </p>
        </CardHeader>

        <CardContent className="flex flex-1 flex-col justify-between gap-3 pt-4 overflow-hidden">
          {/* Quick Prompts */}
          <div className="flex flex-wrap gap-1.5">
            {quickPrompts.map((p) => (
              <button
                key={p}
                type="button"
                disabled={chatLoading}
                onClick={() => sendQuestion(p)}
                className="rounded-xl border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-100 transition cursor-pointer text-left"
              >
                {p}
              </button>
            ))}
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto space-y-3 pr-1 py-2">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${
                  m.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed ${
                    m.role === "user"
                      ? "bg-[#0B192C] text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-800"
                  }`}
                >
                  {m.content}
                  {m.source && m.role === "assistant" && (
                    <div className="mt-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      {m.source === "groq"
                        ? "Powered by Groq Llama 3.3"
                        : "Offline Advisory Fallback"}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {chatLoading && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-600">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                  Analyzing route &amp; spend options...
                </div>
              </div>
            )}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion(question);
            }}
            className="flex gap-2 border-t border-slate-100 pt-3"
          >
            <Input
              placeholder="Ask about a route, hidden spot, or how to save money..."
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              disabled={chatLoading}
            />
            <Button type="submit" disabled={chatLoading || !question.trim()}>
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
