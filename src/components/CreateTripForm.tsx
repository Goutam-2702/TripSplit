"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MapPin, PlaneTakeoff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { CURRENCY_CONFIG } from "@/lib/utils";

export function CreateTripForm() {
  const router = useRouter();
  const { toast } = useToast();

  const [name, setName] = useState("");
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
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
              placeholder="e.g. Ladakh Bike Expedition or Goa New Year"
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
                Initial Travel Mode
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
