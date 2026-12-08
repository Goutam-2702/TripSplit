"use client";

import React, { useEffect, useMemo, useRef } from "react";
import "leaflet/dist/leaflet.css";
import type { RouteSegmentDTO, TripStopDTO, TravelMode } from "@/types/trip";

const MODE_COLORS: Record<TravelMode, string> = {
  TRAIN: "#2563EB",
  CAR_CAB: "#F97316",
  BUS: "#059669",
  FLIGHT: "#7C3AED",
  BIKE: "#D97706",
  WALKING: "#64748B",
};

const MODE_LABELS: Record<TravelMode, string> = {
  TRAIN: "Train",
  CAR_CAB: "Car / Cab",
  BUS: "Bus",
  FLIGHT: "Flight",
  BIKE: "Bike",
  WALKING: "Walking",
};

export function RouteMap({
  stops,
  segments,
}: {
  stops: TripStopDTO[];
  segments: RouteSegmentDTO[];
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);

  const mappableStops = useMemo(
    () =>
      stops.filter(
        (s): s is TripStopDTO & { latitude: number; longitude: number } =>
          s.latitude !== null && s.longitude !== null
      ),
    [stops]
  );

  const routeSignature = useMemo(
    () =>
      stops
        .map((s) => `${s.id}:${s.orderIndex}:${s.latitude ?? ""},${s.longitude ?? ""}:${s.locationName}`)
        .join("|") +
      "::" +
      segments.map((seg) => `${seg.id}:${seg.fromStopId}->${seg.toStopId}:${seg.travelMode}`).join("|"),
    [stops, segments]
  );

  useEffect(() => {
    let cancelled = false;

    async function initMap() {
      if (!containerRef.current || mappableStops.length === 0) return;
      const L = await import("leaflet");
      if (cancelled || !containerRef.current) return;

      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }

      const map = L.map(containerRef.current, {
        scrollWheelZoom: false,
      });
      mapRef.current = map;

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 18,
      }).addTo(map);

      const bounds = L.latLngBounds([]);

      // Draw segments between consecutive mappable stops
      for (let i = 0; i < stops.length - 1; i++) {
        const a = stops[i];
        const b = stops[i + 1];
        if (
          a.latitude != null &&
          a.longitude != null &&
          b.latitude != null &&
          b.longitude != null
        ) {
          const seg = segments.find(
            (s) => s.fromStopId === a.id && s.toStopId === b.id
          );
          const mode = seg?.travelMode ?? "CAR_CAB";
          const color = MODE_COLORS[mode] ?? "#2563EB";
          const polyline = L.polyline(
            [
              [a.latitude, a.longitude],
              [b.latitude, b.longitude],
            ],
            {
              color,
              weight: 4,
              opacity: 0.85,
              dashArray: mode === "FLIGHT" || mode === "WALKING" ? "6, 8" : undefined,
            }
          ).addTo(map);

          polyline.bindTooltip(
            `${a.locationName} → ${b.locationName} (${MODE_LABELS[mode]})`,
            { sticky: true }
          );
        }
      }

      // Draw numbered markers
      stops.forEach((stop, index) => {
        if (stop.latitude == null || stop.longitude == null) return;
        const isFirst = index === 0;
        const isLast = index === stops.length - 1;
        const bg = isFirst ? "#0B192C" : isLast ? "#F97316" : "#2563EB";

        const icon = L.divIcon({
          className: "tripsplit-map-pin",
          html: `<div style="background:${bg};color:#fff;width:28px;height:28px;border-radius:9999px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;border:2.5px solid #fff;box-shadow:0 3px 10px rgba(15,23,42,0.35);">${
            index + 1
          }</div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });

        const marker = L.marker([stop.latitude, stop.longitude], { icon }).addTo(
          map
        );
        marker.bindPopup(
          `<div style="min-width:150px">
            <strong>#${index + 1} ${stop.locationName}</strong>
            ${stop.address ? `<div style="font-size:12px;color:#475569;margin-top:2px">${stop.address}</div>` : ""}
            ${stop.notes ? `<div style="font-size:12px;margin-top:4px">${stop.notes}</div>` : ""}
          </div>`
        );
        bounds.extend([stop.latitude, stop.longitude]);
      });

      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 11 });
      }
    }

    initMap();

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeSignature]);

  if (mappableStops.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-100/70 p-6 text-center text-sm text-slate-500">
        Add latitude/longitude coordinates or use recognized city names (e.g.
        Delhi, Jaipur, Ajmer, Pushkar, Udaipur, Goa, Manali, Mumbai) to
        visualize stops on the map.
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 shadow-xs">
      <div ref={containerRef} className="h-[320px] sm:h-[380px] w-full z-0" />
      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
        <span className="font-semibold text-slate-700">Leg Modes:</span>
        {(Object.keys(MODE_LABELS) as TravelMode[]).map((mode) => (
          <span key={mode} className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: MODE_COLORS[mode] }}
            />
            {MODE_LABELS[mode]}
          </span>
        ))}
      </div>
    </div>
  );
}
