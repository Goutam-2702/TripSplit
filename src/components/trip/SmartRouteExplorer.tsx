"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowRight,
  Bus,
  Car,
  CheckCircle2,
  Compass,
  ExternalLink,
  Fuel,
  Loader2,
  Plane,
  Route,
  Sparkles,
  Train,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { formatDuration } from "@/lib/utils";
import type {
  TrainClassEstimate,
  TrainServiceOption,
} from "@/lib/trips/travel-estimator";

const ExploreMapCanvas = dynamic(
  () =>
    import("@/components/trip/ExploreMapCanvas").then(
      (m) => m.ExploreMapCanvas
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[320px] items-center justify-center rounded-2xl border border-slate-200 bg-slate-100 text-sm text-slate-500">
        Loading OpenStreetMap route explorer...
      </div>
    ),
  }
);

interface RouteExploreResponse {
  from: { name: string; displayName: string; lat: number; lng: number };
  to: { name: string; displayName: string; lat: number; lng: number };
  airDistanceKm: number;
  routingSource: "osrm" | "haversine-fallback";
  routes: Array<{
    id: string;
    label: string;
    distanceKm: number;
    durationMinutes: number;
    coordinates: Array<[number, number]>;
    isShortest: boolean;
    isFastest: boolean;
  }>;
  shortestRoute: {
    id: string;
    label: string;
    distanceKm: number;
    durationMinutes: number;
  };
  fastestRoute: {
    id: string;
    label: string;
    distanceKm: number;
    durationMinutes: number;
  };
  fuel: {
    distanceKm: number;
    mileageKmPerL: number;
    fuelPriceInrPerL: number;
    petrolLitres: number;
    totalFuelCostInr: number;
    perPersonFuelInr: number;
    estimatedDriveMinutes: number;
  };
  bus: {
    distanceKm: number;
    estimatedMinutes: number;
    minFareInr: number;
    maxFareInr: number;
    avgFareInr: number;
  };
  flight: {
    airDistanceKm: number;
    estimatedMinutes: number;
    minFareInr: number;
    maxFareInr: number;
    avgFareInr: number;
    searchUrl: string;
  };
  train: {
    trainCount: number;
    services: TrainServiceOption[];
    classes: TrainClassEstimate[];
    irctcUrl: string;
    note: string;
  };
  recommendation: {
    bestMode: "CAR_CAB" | "TRAIN" | "BUS" | "FLIGHT" | "BIKE";
    title: string;
    reason: string;
    estimatedCostPerPersonInr: number;
    estimatedMinutes: number;
  };
}

export function SmartRouteExplorer({
  initialFrom = "Delhi",
  initialTo = "Jaipur",
  defaultGroupSize = 4,
  quickLegs = [],
  onApplyModeToSegment,
}: {
  initialFrom?: string;
  initialTo?: string;
  defaultGroupSize?: number;
  quickLegs?: Array<{
    segmentId: string;
    fromName: string;
    toName: string;
  }>;
  onApplyModeToSegment?: (
    segmentId: string,
    mode: "CAR_CAB" | "TRAIN" | "BUS" | "FLIGHT" | "BIKE"
  ) => void;
}) {
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [travelDate, setTravelDate] = useState(() =>
    new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10)
  );
  const [groupSize, setGroupSize] = useState(String(defaultGroupSize));
  const [mileage, setMileage] = useState("16");
  const [fuelPrice, setFuelPrice] = useState("102");
  const [activeLegId, setActiveLegId] = useState<string | null>(
    quickLegs[0]?.segmentId ?? null
  );

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<RouteExploreResponse | null>(null);
  const [selectedTrainNumber, setSelectedTrainNumber] = useState<string | null>(
    null
  );

  const runExplore = useCallback(
    async (f: string, t: string) => {
      if (!f.trim() || !t.trim()) return;
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          from: f.trim(),
          to: t.trim(),
          travelDate,
          groupSize: groupSize || "4",
          mileageKmPerL: mileage || "16",
          fuelPriceInrPerL: fuelPrice || "102",
        });
        const res = await fetch(`/api/route-explore?${params.toString()}`);
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || "Could not compute route.");
          return;
        }
        setData(json);
        setSelectedTrainNumber(json.train?.services?.[0]?.trainNumber ?? null);
      } catch {
        setError("Network error while calculating route.");
      } finally {
        setLoading(false);
      }
    },
    [travelDate, groupSize, mileage, fuelPrice]
  );

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({
      from: initialFrom.trim(),
      to: initialTo.trim(),
      travelDate,
      groupSize: groupSize || "4",
      mileageKmPerL: mileage || "16",
      fuelPriceInrPerL: fuelPrice || "102",
    });
    fetch(`/api/route-explore?${params.toString()}`)
      .then(async (res) => {
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setError(json.error || "Could not compute route.");
        } else {
          setData(json);
          setSelectedTrainNumber(json.train?.services?.[0]?.trainNumber ?? null);
        }
      })
      .catch(() => {
        if (!cancelled) setError("Network error while calculating route.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runExplore(from, to);
  };

  return (
    <div className="space-y-6">
      {/* Search & Controls */}
      <Card className="border-blue-200/80">
        <CardHeader className="border-b border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Compass className="h-5 w-5 text-blue-600" />
                Open-Source Route, Fuel &amp; Fare Explorer
              </CardTitle>
              <p className="text-sm text-slate-500">
                Compare shortest &amp; fastest OpenStreetMap (OSRM) road paths,
                petrol required, flight/bus fares, and all Indian Railways train
                classes with direct IRCTC booking.
              </p>
            </div>
            {data && (
              <Badge
                variant={
                  data.routingSource === "osrm" ? "green" : "amber"
                }
              >
                {data.routingSource === "osrm"
                  ? "Live OSRM Road Routing"
                  : "Offline Road Estimate"}
              </Badge>
            )}
          </div>
        </CardHeader>

        <CardContent className="pt-5 space-y-4">
          {quickLegs.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-500 mr-1">
                Trip Legs:
              </span>
              {quickLegs.map((leg) => (
                <button
                  key={leg.segmentId}
                  type="button"
                  onClick={() => {
                    setActiveLegId(leg.segmentId);
                    setFrom(leg.fromName);
                    setTo(leg.toName);
                    runExplore(leg.fromName, leg.toName);
                  }}
                  className={`rounded-xl border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                    activeLegId === leg.segmentId &&
                    from === leg.fromName &&
                    to === leg.toName
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {leg.fromName} → {leg.toName}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 items-end"
          >
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                From City
              </label>
              <Input
                required
                placeholder="e.g. Delhi"
                value={from}
                onChange={(e) => {
                  setActiveLegId(null);
                  setFrom(e.target.value);
                }}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                To City
              </label>
              <Input
                required
                placeholder="e.g. Jaipur"
                value={to}
                onChange={(e) => {
                  setActiveLegId(null);
                  setTo(e.target.value);
                }}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Travel Date
              </label>
              <Input
                type="date"
                value={travelDate}
                onChange={(e) => setTravelDate(e.target.value)}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Mileage (km/L)
              </label>
              <Input
                type="number"
                min="2"
                max="100"
                step="1"
                value={mileage}
                onChange={(e) => setMileage(e.target.value)}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Petrol (₹/L) · Group
              </label>
              <div className="flex gap-1.5">
                <Input
                  type="number"
                  min="20"
                  max="500"
                  value={fuelPrice}
                  onChange={(e) => setFuelPrice(e.target.value)}
                  title="Petrol price per litre (₹)"
                />
                <Input
                  type="number"
                  min="1"
                  max="50"
                  className="w-16"
                  value={groupSize}
                  onChange={(e) => setGroupSize(e.target.value)}
                  title="Number of travelers"
                />
              </div>
            </div>

            <Button type="submit" disabled={loading} className="w-full">
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Route className="h-4 w-4" />
              )}
              Find Best Route
            </Button>
          </form>

          {/* Vehicle Presets */}
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold">Quick Mileage Presets:</span>
            {[
              { label: "SUV / Innova (12 km/L)", val: "12" },
              { label: "Sedan / Hatchback (16 km/L)", val: "16" },
              { label: "Bike / Two-wheeler (45 km/L)", val: "45" },
            ].map((p) => (
              <button
                key={p.val}
                type="button"
                onClick={() => setMileage(p.val)}
                className={`rounded-lg border px-2 py-0.5 font-medium cursor-pointer ${
                  mileage === p.val
                    ? "border-orange-300 bg-orange-50 text-orange-700"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}
        </CardContent>
      </Card>

      {data && (
        <>
          {/* Map + Shortest vs Best Effective Path */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <ExploreMapCanvas
                from={data.from}
                to={data.to}
                routes={data.routes}
              />
            </div>

            <div className="space-y-4 lg:col-span-5">
              {/* Recommended Best Effective Path */}
              <Card className="border-blue-200 bg-gradient-to-br from-[#0B192C] to-blue-800 text-white">
                <CardContent className="pt-5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <Badge className="border-orange-400/30 bg-orange-500/20 text-orange-200">
                      <Sparkles className="h-3.5 w-3.5" />
                      Best Effective Option
                    </Badge>
                    <span className="font-mono text-xs text-blue-200">
                      Air: {data.airDistanceKm} km
                    </span>
                  </div>
                  <h3 className="text-lg font-extrabold">
                    {data.recommendation.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-blue-100">
                    {data.recommendation.reason}
                  </p>
                  <div className="flex items-center justify-between pt-2 border-t border-white/15 text-xs">
                    <span>
                      Est.{" "}
                      <strong className="font-mono text-sm">
                        ₹{data.recommendation.estimatedCostPerPersonInr}
                      </strong>
                      /person
                    </span>
                    <span>
                      Time:{" "}
                      <strong>
                        {formatDuration(data.recommendation.estimatedMinutes)}
                      </strong>
                    </span>
                  </div>
                  {activeLegId && onApplyModeToSegment && (
                    <Button
                      size="sm"
                      variant="accent"
                      className="w-full mt-2"
                      onClick={() =>
                        onApplyModeToSegment(
                          activeLegId,
                          data.recommendation.bestMode
                        )
                      }
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Apply Recommended Mode to Trip Leg
                    </Button>
                  )}
                </CardContent>
              </Card>

              {/* Shortest vs Fastest Path Cards */}
              <div className="grid grid-cols-2 gap-3">
                <Card className="border-emerald-200 bg-emerald-50/40">
                  <CardContent className="pt-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                      Shortest Road Path
                    </p>
                    <p className="mt-1 font-mono text-xl font-extrabold text-slate-900">
                      {data.shortestRoute.distanceKm} km
                    </p>
                    <p className="text-xs text-slate-600">
                      Drive: {formatDuration(data.shortestRoute.durationMinutes)}
                    </p>
                  </CardContent>
                </Card>

                <Card className="border-blue-200 bg-blue-50/40">
                  <CardContent className="pt-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
                      Fastest Road Path
                    </p>
                    <p className="mt-1 font-mono text-xl font-extrabold text-slate-900">
                      {formatDuration(data.fastestRoute.durationMinutes)}
                    </p>
                    <p className="text-xs text-slate-600">
                      Dist: {data.fastestRoute.distanceKm} km
                    </p>
                  </CardContent>
                </Card>
              </div>

              {/* Road Petrol + Bus + Flight Summary */}
              <div className="space-y-3">
                <Card>
                  <CardContent className="pt-4 flex items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                        <Fuel className="h-5 w-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                          <Car className="h-3.5 w-3.5 text-slate-500" />
                          By Road · Petrol Required
                        </h4>
                        <p className="text-xs text-slate-500">
                          {data.fuel.petrolLitres} L @ ₹
                          {data.fuel.fuelPriceInrPerL}/L ({data.fuel.mileageKmPerL}{" "}
                          km/L)
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-base font-extrabold text-slate-900">
                        ₹{data.fuel.totalFuelCostInr.toLocaleString("en-IN")}
                      </p>
                      <p className="font-mono text-[11px] font-semibold text-emerald-700">
                        ₹{data.fuel.perPersonFuelInr}/person
                      </p>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="pt-4 flex items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                        <Bus className="h-5 w-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-slate-900">
                          Volvo / AC Bus Estimate
                        </h4>
                        <p className="text-xs text-slate-500">
                          Est. duration: {formatDuration(data.bus.estimatedMinutes)}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-sm font-extrabold text-slate-900">
                        ₹{data.bus.minFareInr} – ₹{data.bus.maxFareInr}
                      </p>
                      <p className="text-[11px] text-slate-500">per seat</p>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="pt-4 flex items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-purple-600">
                        <Plane className="h-5 w-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-slate-900">
                          Flight Estimate ({data.flight.airDistanceKm} km)
                        </h4>
                        <p className="text-xs text-slate-500">
                          Total door-to-door:{" "}
                          {formatDuration(data.flight.estimatedMinutes)}
                        </p>
                      </div>
                    </div>
                    <div className="text-right space-y-1">
                      <p className="font-mono text-sm font-extrabold text-slate-900">
                        ₹{data.flight.minFareInr.toLocaleString("en-IN")} – ₹
                        {data.flight.maxFareInr.toLocaleString("en-IN")}
                      </p>
                      <a
                        href={data.flight.searchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                      >
                        Check Flights <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>

          {/* Trains List (Number of Trains, Train Name & Number, & Per-Train Ticket Availability) */}
          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 border-b border-slate-100">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Train className="h-5 w-5 text-blue-600" />
                    Trains Between {data.from.name} &amp; {data.to.name}
                  </CardTitle>
                  <Badge variant="blue" className="font-mono">
                    {data.train.trainCount} Trains Found
                  </Badge>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {data.train.note}
                </p>
              </div>
              <Button variant="accent" size="sm" asChild>
                <a
                  href={data.train.irctcUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Book Ticket on IRCTC
                  <ArrowRight className="h-4 w-4" />
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </Button>
            </CardHeader>

            <CardContent className="pt-5 space-y-5">
              {/* Train Selector Cards */}
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {data.train.services.map((srv) => {
                  const isSelected =
                    (selectedTrainNumber ??
                      data.train.services[0]?.trainNumber) === srv.trainNumber;
                  return (
                    <button
                      key={srv.trainNumber}
                      type="button"
                      onClick={() => setSelectedTrainNumber(srv.trainNumber)}
                      className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition cursor-pointer ${
                        isSelected
                          ? "border-blue-600 bg-blue-50/60 ring-2 ring-blue-500/20"
                          : "border-slate-200 bg-white hover:border-blue-300"
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="navy" className="font-mono">
                            #{srv.trainNumber}
                          </Badge>
                          <Badge variant="default">{srv.trainType}</Badge>
                        </div>
                        <h4 className="font-bold text-slate-900 text-sm">
                          {srv.trainName}
                        </h4>
                        <div className="flex items-center justify-between text-xs text-slate-600 font-mono">
                          <span>
                            {srv.departureTime} → {srv.arrivalTime}
                          </span>
                          <span className="font-sans text-slate-500">
                            {formatDuration(srv.durationMinutes)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400">
                          Runs: {srv.runsOn}
                        </p>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2.5">
                        {srv.classes.map((c) => (
                          <span
                            key={c.code}
                            className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                              c.availabilityStatus === "AVAILABLE"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : c.availabilityStatus === "LIMITED"
                                  ? "border-amber-200 bg-amber-50 text-amber-700"
                                  : "border-rose-200 bg-rose-50 text-rose-700"
                            }`}
                          >
                            {c.code}: {c.seatsSummary}
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Selected Train Detailed Class Availability & Pricing */}
              {(() => {
                const activeTrain =
                  data.train.services.find(
                    (s) => s.trainNumber === selectedTrainNumber
                  ) ?? data.train.services[0];
                if (!activeTrain) return null;

                return (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
                          Selected Train Ticket Availability
                        </p>
                        <h5 className="text-base font-extrabold text-slate-900">
                          #{activeTrain.trainNumber} — {activeTrain.trainName} (
                          {activeTrain.departureTime} →{" "}
                          {activeTrain.arrivalTime})
                        </h5>
                      </div>
                      <Button variant="accent" size="sm" asChild>
                        <a
                          href={data.train.irctcUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Book #{activeTrain.trainNumber} on IRCTC
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </Button>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[620px] text-left text-sm bg-white rounded-xl overflow-hidden border border-slate-200">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-500">
                            <th className="py-2.5 px-3">Class</th>
                            <th className="py-2.5 px-3">Est. Ticket / Person</th>
                            <th className="py-2.5 px-3">
                              Group Total ({groupSize || 1} travelers)
                            </th>
                            <th className="py-2.5 px-3">Ticket Availability</th>
                            <th className="py-2.5 px-3 text-right">Booking</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {activeTrain.classes.map((cls) => (
                            <tr key={cls.code} className="hover:bg-slate-50/80">
                              <td className="py-3 px-3">
                                <div className="flex items-center gap-2">
                                  <Badge variant="navy" className="font-mono">
                                    {cls.code}
                                  </Badge>
                                  <span className="font-semibold text-slate-900">
                                    {cls.name}
                                  </span>
                                </div>
                              </td>
                              <td className="py-3 px-3 font-mono font-bold text-slate-900">
                                ₹{cls.farePerPersonInr.toLocaleString("en-IN")}
                              </td>
                              <td className="py-3 px-3 font-mono text-slate-600">
                                ₹{cls.groupTotalInr.toLocaleString("en-IN")}
                              </td>
                              <td className="py-3 px-3">
                                <div className="flex flex-col gap-0.5">
                                  <Badge
                                    variant={
                                      cls.availabilityStatus === "AVAILABLE"
                                        ? "green"
                                        : cls.availabilityStatus === "LIMITED"
                                          ? "amber"
                                          : "rose"
                                    }
                                    className="w-fit font-mono"
                                  >
                                    {cls.seatsSummary} · {cls.availabilityLabel}
                                  </Badge>
                                </div>
                              </td>
                              <td className="py-3 px-3 text-right">
                                <a
                                  href={data.train.irctcUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-700 hover:bg-orange-100"
                                >
                                  IRCTC <ExternalLink className="h-3 w-3" />
                                </a>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
