"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowDown,
  ArrowUp,
  Bike,
  Bus,
  Car,
  Clock,
  Compass,
  Edit3,
  Footprints,
  MapPin,
  Plane,
  Plus,
  Sparkles,
  Train,
  Trash2,
  Utensils,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { formatDateTimeShort, formatDuration } from "@/lib/utils";
import { SmartRouteExplorer } from "@/components/trip/SmartRouteExplorer";
import type {
  HydratedTripDTO,
  RouteSegmentDTO,
  TravelMode,
  TripStopDTO,
} from "@/types/trip";

const RouteMap = dynamic(
  () => import("@/components/trip/RouteMap").then((m) => m.RouteMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[320px] items-center justify-center rounded-2xl border border-slate-200 bg-slate-100 text-sm text-slate-500">
        Loading interactive map…
      </div>
    ),
  }
);

const TRAVEL_MODES: Array<{
  value: TravelMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: "CAR_CAB", label: "Car / Cab", icon: Car },
  { value: "TRAIN", label: "Train", icon: Train },
  { value: "BUS", label: "Bus", icon: Bus },
  { value: "FLIGHT", label: "Flight", icon: Plane },
  { value: "BIKE", label: "Bike / Two-wheeler", icon: Bike },
  { value: "WALKING", label: "Walking", icon: Footprints },
];

function parseJsonList(val: string | null): string[] {
  if (!val) return [];
  try {
    const parsed = JSON.parse(val);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function RoutePlannerTab({
  trip,
  canEdit,
  onTripUpdated,
}: {
  trip: HydratedTripDTO;
  canEdit: boolean;
  onTripUpdated: (trip: HydratedTripDTO) => void;
}) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [routeView, setRouteView] = useState<"itinerary" | "explorer">(
    "itinerary"
  );

  // Add / Insert Stop modal state
  const [stopModalOpen, setStopModalOpen] = useState(false);
  const [editingStop, setEditingStop] = useState<TripStopDTO | null>(null);
  const [insertAtIndex, setInsertAtIndex] = useState<number>(trip.stops.length);

  const [locationName, setLocationName] = useState("");
  const [address, setAddress] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [plannedArrival, setPlannedArrival] = useState("");
  const [plannedDeparture, setPlannedDeparture] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("");
  const [notes, setNotes] = useState("");

  const openAddStopModal = (index: number) => {
    setEditingStop(null);
    setInsertAtIndex(index);
    setLocationName("");
    setAddress("");
    setLatitude("");
    setLongitude("");
    setPlannedArrival("");
    setPlannedDeparture("");
    setDurationMinutes("");
    setNotes("");
    setStopModalOpen(true);
  };

  const openEditStopModal = (stop: TripStopDTO) => {
    setEditingStop(stop);
    setLocationName(stop.locationName);
    setAddress(stop.address ?? "");
    setLatitude(stop.latitude !== null ? String(stop.latitude) : "");
    setLongitude(stop.longitude !== null ? String(stop.longitude) : "");
    setPlannedArrival(
      stop.plannedArrival ? stop.plannedArrival.slice(0, 16) : ""
    );
    setPlannedDeparture(
      stop.plannedDeparture ? stop.plannedDeparture.slice(0, 16) : ""
    );
    setDurationMinutes(
      stop.durationMinutes !== null ? String(stop.durationMinutes) : ""
    );
    setNotes(stop.notes ?? "");
    setStopModalOpen(true);
  };

  const handleSaveStop = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        locationName,
        address: address.trim() || null,
        latitude: latitude.trim() ? Number(latitude) : null,
        longitude: longitude.trim() ? Number(longitude) : null,
        plannedArrival: plannedArrival
          ? new Date(plannedArrival).toISOString()
          : null,
        plannedDeparture: plannedDeparture
          ? new Date(plannedDeparture).toISOString()
          : null,
        durationMinutes: durationMinutes ? Number(durationMinutes) : null,
        notes: notes.trim() || null,
        expectedVersion: trip.version,
      };

      const url = editingStop
        ? `/api/trips/${trip.id}/stops/${editingStop.id}`
        : `/api/trips/${trip.id}/stops`;
      const method = editingStop ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingStop ? payload : { ...payload, insertAtIndex }
        ),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({
          title: res.status === 409 ? "Sync Conflict" : "Error",
          description: json.error,
          type: "error",
        });
        return;
      }
      onTripUpdated(json.trip);
      setStopModalOpen(false);
      toast({
        title: editingStop ? "Stop updated" : "Stop added to route",
        type: "success",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteStop = async (stop: TripStopDTO) => {
    if (trip.stops.length <= 2) {
      toast({
        title: "Minimum 2 stops required",
        description: "A trip must keep at least an origin and destination.",
        type: "error",
      });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(
        `/api/trips/${trip.id}/stops/${stop.id}?expectedVersion=${trip.version}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok) {
        toast({ title: json.error || "Failed to delete stop", type: "error" });
        return;
      }
      onTripUpdated(json.trip);
      toast({ title: `Removed ${stop.locationName}`, type: "info" });
    } finally {
      setBusy(false);
    }
  };

  const handleMoveStop = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= trip.stops.length) return;
    const next = [...trip.stops];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);

    setBusy(true);
    try {
      const res = await fetch(`/api/trips/${trip.id}/stops/reorder`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderedStopIds: next.map((s) => s.id),
          expectedVersion: trip.version,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: json.error || "Reorder failed", type: "error" });
        return;
      }
      onTripUpdated(json.trip);
      toast({ title: "Route order updated for all members", type: "success" });
    } finally {
      setBusy(false);
    }
  };

  const handleChangeTravelMode = async (
    segment: RouteSegmentDTO,
    travelMode: TravelMode
  ) => {
    setBusy(true);
    try {
      const res = await fetch(
        `/api/trips/${trip.id}/segments/${segment.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            travelMode,
            expectedVersion: trip.version,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        toast({ title: json.error || "Failed to update mode", type: "error" });
        return;
      }
      onTripUpdated(json.trip);
      toast({ title: "Travel mode saved", type: "success" });
    } finally {
      setBusy(false);
    }
  };

  const quickLegs = trip.segments
    .map((seg) => {
      const fromStop = trip.stops.find((s) => s.id === seg.fromStopId);
      const toStop = trip.stops.find((s) => s.id === seg.toStopId);
      if (!fromStop || !toStop) return null;
      return {
        segmentId: seg.id,
        fromName: fromStop.locationName,
        toName: toStop.locationName,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => setRouteView("itinerary")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
              routeView === "itinerary"
                ? "bg-[#0B192C] text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Itinerary &amp; Multi-Stop Map
          </button>
          <button
            type="button"
            onClick={() => setRouteView("explorer")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
              routeView === "explorer"
                ? "bg-blue-600 text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Shortest Path, Petrol &amp; Train/Flight Fares
          </button>
        </div>
      </div>

      {routeView === "explorer" ? (
        <SmartRouteExplorer
          initialFrom={quickLegs[0]?.fromName ?? trip.origin}
          initialTo={quickLegs[0]?.toName ?? trip.destination}
          defaultGroupSize={
            trip.members.filter((m) => m.status === "ACTIVE").length || 4
          }
          quickLegs={quickLegs}
          onApplyModeToSegment={
            canEdit
              ? (segmentId, mode) => {
                  const seg = trip.segments.find((s) => s.id === segmentId);
                  if (seg) handleChangeTravelMode(seg, mode);
                }
              : undefined
          }
        />
      ) : (
        <>
          {/* Map Section */}
          <RouteMap stops={trip.stops} segments={trip.segments} />

          {/* Route Timeline */}
          <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 border-b border-slate-100">
          <div>
            <CardTitle className="text-lg">Multi-Stop Itinerary</CardTitle>
            <p className="text-sm text-slate-500">
              Insert intermediate stops anywhere, reorder legs, and choose the
              travel mode between consecutive stops.
            </p>
          </div>
          {canEdit && (
            <Button
              size="sm"
              onClick={() => openAddStopModal(trip.stops.length)}
              disabled={busy}
            >
              <Plus className="h-4 w-4" />
              Add Stop at End
            </Button>
          )}
        </CardHeader>

        <CardContent className="pt-6 space-y-2">
          {trip.stops.map((stop, idx) => {
            const isFirst = idx === 0;
            const isLast = idx === trip.stops.length - 1;
            const nextStop = trip.stops[idx + 1];
            const segment = nextStop
              ? trip.segments.find(
                  (s) => s.fromStopId === stop.id && s.toStopId === nextStop.id
                )
              : undefined;
            const places = parseJsonList(stop.suggestedPlaces);
            const foods = parseJsonList(stop.suggestedFood);

            return (
              <div key={stop.id}>
                {/* Stop Card */}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-blue-200">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-3">
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white ${
                          isFirst
                            ? "bg-[#0B192C]"
                            : isLast
                              ? "bg-orange-500"
                              : "bg-blue-600"
                        }`}
                      >
                        {idx + 1}
                      </div>
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-base font-bold text-slate-900">
                            {stop.locationName}
                          </h4>
                          {isFirst && <Badge variant="navy">Origin</Badge>}
                          {isLast && <Badge variant="orange">Destination</Badge>}
                          {!isFirst && !isLast && (
                            <Badge variant="blue">Stop #{idx + 1}</Badge>
                          )}
                          {stop.durationMinutes ? (
                            <Badge variant="default">
                              <Clock className="h-3 w-3" />
                              {formatDuration(stop.durationMinutes)}
                            </Badge>
                          ) : null}
                        </div>

                        {stop.address && (
                          <p className="flex items-center gap-1 text-xs text-slate-500">
                            <MapPin className="h-3.5 w-3.5 text-slate-400" />
                            {stop.address}
                          </p>
                        )}

                        {(stop.plannedArrival || stop.plannedDeparture) && (
                          <p className="text-xs text-slate-500">
                            {stop.plannedArrival &&
                              `Arrive: ${formatDateTimeShort(stop.plannedArrival)}`}
                            {stop.plannedArrival && stop.plannedDeparture
                              ? " · "
                              : ""}
                            {stop.plannedDeparture &&
                              `Depart: ${formatDateTimeShort(stop.plannedDeparture)}`}
                          </p>
                        )}

                        {stop.notes && (
                          <p className="text-sm text-slate-700 pt-1">
                            {stop.notes}
                          </p>
                        )}

                        {(places.length > 0 || foods.length > 0) && (
                          <div className="mt-2 flex flex-wrap gap-2 pt-1">
                            {places.length > 0 && (
                              <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-blue-50/70 px-2.5 py-1 text-[11px] text-blue-800">
                                <Compass className="h-3 w-3 text-blue-600" />
                                <span className="font-semibold">Visit:</span>
                                {places.slice(0, 3).join(", ")}
                              </div>
                            )}
                            {foods.length > 0 && (
                              <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-orange-50/80 px-2.5 py-1 text-[11px] text-orange-800">
                                <Utensils className="h-3 w-3 text-orange-600" />
                                <span className="font-semibold">Try:</span>
                                {foods.slice(0, 3).join(", ")}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {canEdit && (
                      <div className="flex items-center gap-1 self-end sm:self-start">
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={busy || isFirst}
                          onClick={() => handleMoveStop(idx, -1)}
                          title="Move stop earlier"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={busy || isLast}
                          onClick={() => handleMoveStop(idx, 1)}
                          title="Move stop later"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={busy}
                          onClick={() => openEditStopModal(stop)}
                          title="Edit stop"
                        >
                          <Edit3 className="h-4 w-4" />
                        </Button>
                        {trip.stops.length > 2 && (
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={busy}
                            onClick={() => handleDeleteStop(stop)}
                            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                            title="Delete stop"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Segment connector + Insert Stop Between button */}
                {nextStop && (
                  <div className="relative ml-4 border-l-2 border-dashed border-slate-300 py-3 pl-6">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-700">
                        <span>
                          {stop.locationName} → {nextStop.locationName}
                        </span>
                        {segment?.distanceKm ? (
                          <Badge variant="default">
                            ~{segment.distanceKm} km
                          </Badge>
                        ) : null}
                        {segment?.estimatedMinutes ? (
                          <Badge variant="default">
                            ~{formatDuration(segment.estimatedMinutes)}
                          </Badge>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {segment && (
                          <Select
                            disabled={!canEdit || busy}
                            value={segment.travelMode}
                            onChange={(e) =>
                              handleChangeTravelMode(
                                segment,
                                e.target.value as TravelMode
                              )
                            }
                            className="h-8 w-auto min-w-[140px] rounded-lg bg-white text-xs font-semibold"
                          >
                            {TRAVEL_MODES.map((m) => (
                              <option key={m.value} value={m.value}>
                                {m.label}
                              </option>
                            ))}
                          </Select>
                        )}

                        {canEdit && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            onClick={() => openAddStopModal(idx + 1)}
                            className="h-8 text-xs"
                          >
                            <Plus className="h-3.5 w-3.5 text-blue-600" />
                            Insert Stop Here
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>
        </>
      )}

      {/* Add / Edit Stop Modal */}
      <Modal
        open={stopModalOpen}
        onOpenChange={setStopModalOpen}
        title={
          editingStop
            ? `Edit Stop: ${editingStop.locationName}`
            : `Insert Stop at Position #${insertAtIndex + 1}`
        }
        description="Recognized cities automatically populate map coordinates, local attractions, and food suggestions."
      >
        <form onSubmit={handleSaveStop} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Location / City Name *
            </label>
            <Input
              required
              placeholder="e.g. Ajmer"
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Address or Landmark
            </label>
            <Input
              placeholder="e.g. Ajmer Junction / Ana Sagar Lake"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Planned Arrival
              </label>
              <Input
                type="datetime-local"
                value={plannedArrival}
                onChange={(e) => setPlannedArrival(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Planned Departure
              </label>
              <Input
                type="datetime-local"
                value={plannedDeparture}
                onChange={(e) => setPlannedDeparture(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Stay (Minutes)
              </label>
              <Input
                type="number"
                min="0"
                placeholder="e.g. 180"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Latitude (Optional)
              </label>
              <Input
                type="number"
                step="any"
                placeholder="Auto"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Longitude (Optional)
              </label>
              <Input
                type="number"
                step="any"
                placeholder="Auto"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Notes
            </label>
            <Textarea
              placeholder="Meetup point, hotel check-in details, or sightseeing plan..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
              <Sparkles className="h-3.5 w-3.5 text-orange-500" />
              Auto-syncs route segments
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStopModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {editingStop ? "Save Stop" : "Insert Stop"}
              </Button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
