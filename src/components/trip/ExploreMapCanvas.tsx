"use client";

import React, { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

interface MapPoint {
  name: string;
  lat: number;
  lng: number;
}

interface RoutePolyline {
  id: string;
  label: string;
  distanceKm: number;
  durationMinutes: number;
  coordinates: Array<[number, number]>;
  isShortest: boolean;
  isFastest: boolean;
}

export function ExploreMapCanvas({
  from,
  to,
  routes,
}: {
  from: MapPoint;
  to: MapPoint;
  routes: RoutePolyline[];
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function renderMap() {
      if (!containerRef.current) return;
      const L = await import("leaflet");
      if (cancelled || !containerRef.current) return;

      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }

      const map = L.map(containerRef.current, { scrollWheelZoom: false });
      mapRef.current = map;

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 18,
      }).addTo(map);

      const bounds = L.latLngBounds([
        [from.lat, from.lng],
        [to.lat, to.lng],
      ]);

      // Direct Air / Flight corridor
      L.polyline(
        [
          [from.lat, from.lng],
          [to.lat, to.lng],
        ],
        {
          color: "#7C3AED",
          weight: 2.5,
          opacity: 0.65,
          dashArray: "5, 8",
        }
      )
        .bindTooltip(`Direct Flight Corridor (${from.name} → ${to.name})`, {
          sticky: true,
        })
        .addTo(map);

      // Road routes (alternative / shortest / fastest)
      routes.forEach((route) => {
        if (route.coordinates.length < 2) return;
        const color = route.isFastest
          ? "#2563EB"
          : route.isShortest
            ? "#059669"
            : "#F97316";

        const line = L.polyline(route.coordinates, {
          color,
          weight: route.isFastest ? 5 : 4,
          opacity: route.isFastest ? 0.9 : 0.75,
          dashArray: !route.isFastest && route.isShortest ? "8, 6" : undefined,
        }).addTo(map);

        const tags = [
          route.isFastest ? "Fastest" : "",
          route.isShortest ? "Shortest" : "",
        ]
          .filter(Boolean)
          .join(" & ");

        line.bindTooltip(
          `${tags ? `[${tags}] ` : ""}${route.label}: ${route.distanceKm} km`,
          { sticky: true }
        );

        route.coordinates.forEach((pt) => bounds.extend(pt));
      });

      const makePin = (label: string, bg: string) =>
        L.divIcon({
          className: "tripsplit-explore-pin",
          html: `<div style="background:${bg};color:#fff;padding:3px 9px;border-radius:9999px;font-weight:800;font-size:11px;border:2px solid #fff;box-shadow:0 3px 10px rgba(15,23,42,0.35);white-space:nowrap;">${label}</div>`,
          iconSize: [70, 26],
          iconAnchor: [35, 13],
        });

      L.marker([from.lat, from.lng], {
        icon: makePin(`A · ${from.name}`, "#0B192C"),
      }).addTo(map);

      L.marker([to.lat, to.lng], {
        icon: makePin(`B · ${to.name}`, "#F97316"),
      }).addTo(map);

      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 11 });
      }
    }

    renderMap();

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [from, to, routes]);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 shadow-xs">
      <div ref={containerRef} className="h-[300px] sm:h-[360px] w-full z-0" />
      <div className="flex flex-wrap items-center gap-4 border-t border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <span className="inline-block h-1.5 w-5 rounded-full bg-blue-600" />
          Fastest / Best Road Route
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium">
          <span className="inline-block h-1.5 w-5 rounded-full bg-emerald-600" />
          Shortest Road Path
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium">
          <span className="inline-block h-0.5 w-5 border-t-2 border-dashed border-purple-600" />
          Air / Flight Corridor
        </span>
      </div>
    </div>
  );
}
