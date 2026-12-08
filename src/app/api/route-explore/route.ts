import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, ApiError } from "@/lib/api-errors";
import {
  haversineDistanceKm,
  lookupCitySuggestions,
} from "@/lib/trips/route-service";
import {
  buildIrctcBookingUrl,
  estimateBusOption,
  estimateFlightOption,
  estimateFuelUsage,
  estimateTrainClasses,
  estimateTrainServices,
  recommendBestEffectiveMode,
} from "@/lib/trips/travel-estimator";

const querySchema = z.object({
  from: z.string().trim().min(2, "Origin is required"),
  to: z.string().trim().min(2, "Destination is required"),
  travelDate: z.string().optional(),
  groupSize: z.coerce.number().int().min(1).max(50).default(4),
  mileageKmPerL: z.coerce.number().min(2).max(100).default(16),
  fuelPriceInrPerL: z.coerce.number().min(20).max(500).default(102),
});

interface ResolvedPlace {
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  source: "directory" | "nominatim";
}

const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 120;
const placeCache = new Map<string, { value: ResolvedPlace; expiresAt: number }>();
const osrmCache = new Map<
  string,
  { value: { routes: OsrmRouteVariant[]; routingSource: "osrm" | "haversine-fallback" }; expiresAt: number }
>();

function setBoundedCache<T>(
  cache: Map<string, { value: T; expiresAt: number }>,
  key: string,
  value: T
) {
  if (cache.size >= MAX_CACHE_ENTRIES && !cache.has(key)) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

async function resolvePlace(name: string): Promise<ResolvedPlace | null> {
  const local = lookupCitySuggestions(name);
  if (local) {
    return {
      name,
      displayName: name,
      lat: local.lat,
      lng: local.lng,
      source: "directory",
    };
  }

  const cacheKey = name.trim().toLowerCase();
  const cached = placeCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
      name
    )}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "TripSplit-HackathonApp/1.0",
        Accept: "application/json",
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) return null;
    const arr = (await res.json()) as Array<{
      lat: string;
      lon: string;
      display_name?: string;
    }>;
    if (!arr || arr.length === 0) return null;
    const lat = Number.parseFloat(arr[0].lat);
    const lng = Number.parseFloat(arr[0].lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

    const resolved: ResolvedPlace = {
      name,
      displayName: arr[0].display_name || name,
      lat,
      lng,
      source: "nominatim",
    };
    setBoundedCache(placeCache, cacheKey, resolved);
    return resolved;
  } catch {
    return null;
  }
}

export interface OsrmRouteVariant {
  id: string;
  label: string;
  distanceKm: number;
  durationMinutes: number;
  coordinates: Array<[number, number]>; // [lat, lng] for Leaflet
  isShortest: boolean;
  isFastest: boolean;
}

async function fetchOsrmRoutes(
  from: ResolvedPlace,
  to: ResolvedPlace
): Promise<{ routes: OsrmRouteVariant[]; routingSource: "osrm" | "haversine-fallback" }> {
  const routeKey = `${from.lat.toFixed(4)},${from.lng.toFixed(4)}->${to.lat.toFixed(4)},${to.lng.toFixed(4)}`;
  const cached = osrmCache.get(routeKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?alternatives=true&overview=full&geometries=geojson`;
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) throw new Error("OSRM failed");
    const json = (await res.json()) as {
      code?: string;
      routes?: Array<{
        distance: number;
        duration: number;
        geometry?: { coordinates: Array<[number, number]> };
      }>;
    };

    if (json.code !== "Ok" || !json.routes || json.routes.length === 0) {
      throw new Error("No OSRM routes");
    }

    const mapped = json.routes.map((r, idx) => ({
      id: `route-${idx}`,
      label: idx === 0 ? "Primary Highway Route" : `Alternative Route #${idx}`,
      distanceKm: Math.round((r.distance / 1000) * 10) / 10,
      durationMinutes: Math.max(5, Math.round(r.duration / 60)),
      coordinates: (r.geometry?.coordinates ?? []).map(
        ([lng, lat]): [number, number] => [lat, lng]
      ),
      isShortest: false,
      isFastest: false,
    }));

    const minDist = Math.min(...mapped.map((m) => m.distanceKm));
    const minDur = Math.min(...mapped.map((m) => m.durationMinutes));

    mapped.forEach((m) => {
      if (m.distanceKm === minDist) m.isShortest = true;
      if (m.durationMinutes === minDur) m.isFastest = true;
    });

    const result = { routes: mapped, routingSource: "osrm" as const };
    setBoundedCache(osrmCache, routeKey, result);
    return result;
  } catch {
    // Graceful deterministic fallback when OSRM is unavailable
    const airKm = haversineDistanceKm(from.lat, from.lng, to.lat, to.lng);
    const roadKm = Math.round(airKm * 1.22 * 10) / 10;
    const durationMinutes = Math.max(10, Math.round((roadKm / 55) * 60));

    return {
      routes: [
        {
          id: "fallback-0",
          label: "Estimated Road Corridor",
          distanceKm: roadKm,
          durationMinutes,
          coordinates: [
            [from.lat, from.lng],
            [to.lat, to.lng],
          ],
          isShortest: true,
          isFastest: true,
        },
      ],
      routingSource: "haversine-fallback",
    };
  }
}

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const parsed = querySchema.parse({
      from: sp.get("from") ?? "",
      to: sp.get("to") ?? "",
      travelDate: sp.get("travelDate") ?? undefined,
      groupSize: sp.get("groupSize") ?? 4,
      mileageKmPerL: sp.get("mileageKmPerL") ?? 16,
      fuelPriceInrPerL: sp.get("fuelPriceInrPerL") ?? 102,
    });

    const [fromPlace, toPlace] = await Promise.all([
      resolvePlace(parsed.from),
      resolvePlace(parsed.to),
    ]);

    if (!fromPlace) {
      throw new ApiError(
        404,
        `Could not locate "${parsed.from}" on OpenStreetMap. Try a city name like Delhi, Jaipur, Mumbai, or Patna.`
      );
    }
    if (!toPlace) {
      throw new ApiError(
        404,
        `Could not locate "${parsed.to}" on OpenStreetMap. Try a city name like Udaipur, Goa, Pushkar, or Manali.`
      );
    }

    const airDistanceKm = haversineDistanceKm(
      fromPlace.lat,
      fromPlace.lng,
      toPlace.lat,
      toPlace.lng
    );

    const { routes, routingSource } = await fetchOsrmRoutes(fromPlace, toPlace);
    const shortestRoute =
      routes.find((r) => r.isShortest) ?? routes[0];
    const fastestRoute =
      routes.find((r) => r.isFastest) ?? routes[0];

    const drivingKm = shortestRoute.distanceKm;
    const fuel = estimateFuelUsage(drivingKm, {
      mileageKmPerL: parsed.mileageKmPerL,
      fuelPriceInrPerL: parsed.fuelPriceInrPerL,
      groupSize: parsed.groupSize,
      durationMinutes: fastestRoute.durationMinutes,
    });

    const railDistanceKm = Math.max(airDistanceKm * 1.12, drivingKm * 0.94);
    const trainClasses = estimateTrainClasses(
      railDistanceKm,
      parsed.groupSize,
      parsed.travelDate
    );
    const trainServices = estimateTrainServices(
      fromPlace.name,
      toPlace.name,
      railDistanceKm,
      parsed.groupSize,
      parsed.travelDate
    );
    const train3A = trainClasses.find((c) => c.code === "3A") ?? trainClasses[0];
    const trainCC = trainClasses.find((c) => c.code === "CC");

    const bus = estimateBusOption(drivingKm, fastestRoute.durationMinutes);
    const flight = estimateFlightOption(
      fromPlace.name,
      toPlace.name,
      airDistanceKm
    );

    const recommendation = recommendBestEffectiveMode({
      drivingKm,
      airKm: airDistanceKm,
      groupSize: parsed.groupSize,
      fuel,
      train3A,
      trainCC,
      bus,
      flight,
    });

    return NextResponse.json({
      from: fromPlace,
      to: toPlace,
      airDistanceKm,
      routingSource,
      routes,
      shortestRoute,
      fastestRoute,
      fuel,
      bus,
      flight,
      train: {
        trainCount: trainServices.length,
        services: trainServices,
        classes: trainClasses,
        irctcUrl: buildIrctcBookingUrl(),
        note: "Corridor schedule & estimated Indian Railways distance-slab fares/availability outlook. Click 'Book on IRCTC' for live seat inventory.",
      },
      recommendation,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
