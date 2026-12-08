"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Loader2,
  MapPin,
  PlaneTakeoff,
  Plus,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { CURRENCY_CONFIG } from "@/lib/utils";

interface DraftStoppage {
  id: string;
  locationName: string;
  travelModeFromPrev: "CAR_CAB" | "BUS" | "TRAIN" | "FLIGHT" | "BIKE" | "WALKING";
  notes: string;
}

export function CreateTripForm() {
  const router = useRouter();
  const { toast } = useToast();

  const [name, setName] = useState("");
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [stoppages, setStoppages] = useState<DraftStoppage[]>([]);
  const [startDate, setStartDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(() =>
    new Date(Date.now() + 5 * 86400_000).toISOString().slice(0, 10)
  );
  const [baseCurrency, setBaseCurrency] = useState("INR");
  const [budgetMajor, setBudgetMajor] = useState("");
  const [initialTravelMode, setInitialTravelMode] = useState("TRAIN");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addStoppage = () => {
    setStoppages((prev) => [
      ...prev,
      {
        id: Math.random().toString(36).slice(2),
        locationName: "",
        travelModeFromPrev: "CAR_CAB",
        notes: "",
      },
    ]);
  };

  const updateStoppage = (
    id: string,
    patch: Partial<Omit<DraftStoppage, "id">>
  ) => {
    setStoppages((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...patch } : s))
    );
  };

  const removeStoppage = (id: string) => {
    setStoppages((prev) => prev.filter((s) => s.id !== id));
  };

  const moveStoppage = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= stoppages.length) return;
    setStoppages((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const cleanStoppages = stoppages
        .filter((s) => s.locationName.trim().length >= 2)
        .map((s) => ({
          locationName: s.locationName.trim(),
          travelModeFromPrev: s.travelModeFromPrev,
          notes: s.notes.trim() || null,
        }));

      const res = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          origin,
          destination,
          startDate: `${startDate}T06:00:00.000Z`,
          endDate: `${endDate}T20:00:00.000Z`,
          baseCurrency,
          budgetMajor: budgetMajor ? Number(budgetMajor) : null,
          initialTravelMode,
          description: description.trim() || null,
          stoppages: cleanStoppages,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not create trip.");
        return;
      }
      toast({
        title: "Trip created!",
        description: `Invite code: ${json.trip.inviteCode}`,
        type: "success",
      });
      router.push(`/trips/${json.trip.id}`);
      router.refresh();
    } catch {
      setError("Network error while creating trip.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <CardContent className="pt-6">
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Trip Name *
            </label>
            <Input
              required
              placeholder="e.g. Rajasthan Heritage Tour or Goa New Year"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Origin City *
              </label>
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-blue-600" />
                <Input
                  required
                  className="pl-9"
                  placeholder="e.g. Delhi"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Destination City *
              </label>
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-orange-500" />
                <Input
                  required
                  className="pl-9"
                  placeholder="e.g. Udaipur"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Add Stoppage Section */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Intermediate Stoppages (Optional)
                </h3>
                <p className="text-xs text-slate-500">
                  Add stops between {origin || "Origin"} and{" "}
                  {destination || "Destination"} right away (you can also edit
                  or insert stops later).
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addStoppage}
              >
                <Plus className="h-4 w-4 text-blue-600" />
                Add Stoppage
              </Button>
            </div>

            {stoppages.length > 0 && (
              <div className="space-y-2.5">
                {stoppages.map((stop, idx) => (
                  <div
                    key={stop.id}
                    className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-12 items-center"
                  >
                    <div className="sm:col-span-5 flex items-center gap-2">
                      <Badge variant="blue" className="shrink-0 font-mono">
                        #{idx + 1}
                      </Badge>
                      <Input
                        required
                        placeholder="Stoppage city (e.g. Jaipur)"
                        value={stop.locationName}
                        onChange={(e) =>
                          updateStoppage(stop.id, {
                            locationName: e.target.value,
                          })
                        }
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <Select
                        value={stop.travelModeFromPrev}
                        onChange={(e) =>
                          updateStoppage(stop.id, {
                            travelModeFromPrev: e.target
                              .value as DraftStoppage["travelModeFromPrev"],
                          })
                        }
                        title="Travel mode to reach this stoppage"
                      >
                        <option value="TRAIN">Via Train</option>
                        <option value="CAR_CAB">Via Car / Cab</option>
                        <option value="BUS">Via Bus</option>
                        <option value="FLIGHT">Via Flight</option>
                        <option value="BIKE">Via Bike</option>
                        <option value="WALKING">Via Walking</option>
                      </Select>
                    </div>

                    <div className="sm:col-span-2">
                      <Input
                        placeholder="Notes (opt.)"
                        value={stop.notes}
                        onChange={(e) =>
                          updateStoppage(stop.id, { notes: e.target.value })
                        }
                      />
                    </div>

                    <div className="sm:col-span-2 flex justify-end gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={idx === 0}
                        onClick={() => moveStoppage(idx, -1)}
                        title="Move up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={idx === stoppages.length - 1}
                        onClick={() => moveStoppage(idx, 1)}
                        title="Move down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeStoppage(stop.id)}
                        className="text-rose-600 hover:bg-rose-50"
                        title="Remove stoppage"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}

                <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs font-semibold text-slate-600">
                  <span>Route Preview:</span>
                  <span className="text-[#0B192C]">
                    {[
                      origin || "Origin",
                      ...stoppages.map((s, i) => s.locationName || `Stop #${i + 1}`),
                      destination || "Destination",
                    ].join(" → ")}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Start Date *
              </label>
              <Input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                End Date *
              </label>
              <Input
                type="date"
                required
                min={startDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Base Currency
              </label>
              <Select
                value={baseCurrency}
                onChange={(e) => setBaseCurrency(e.target.value)}
              >
                {Object.entries(CURRENCY_CONFIG).map(([code, meta]) => (
                  <option key={code} value={code}>
                    {code} — {meta.symbol}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Default Travel Mode
              </label>
              <Select
                value={initialTravelMode}
                onChange={(e) => setInitialTravelMode(e.target.value)}
              >
                <option value="CAR_CAB">Car / Cab</option>
                <option value="TRAIN">Train</option>
                <option value="BUS">Bus</option>
                <option value="FLIGHT">Flight</option>
                <option value="BIKE">Bike / Two-wheeler</option>
                <option value="WALKING">Walking</option>
              </Select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Group Budget (Optional)
              </label>
              <Input
                type="number"
                min="0"
                step="1"
                placeholder="e.g. 25000"
                value={budgetMajor}
                onChange={(e) => setBudgetMajor(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Trip Description &amp; Notes
            </label>
            <Textarea
              placeholder="Outline accommodation plans, meetup times, or group expectations..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => router.back()}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <PlaneTakeoff className="h-4 w-4" />
              )}
              Create Trip &amp; Generate Invite Link
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
