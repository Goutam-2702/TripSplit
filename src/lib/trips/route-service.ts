import type { Prisma, TravelMode } from "@prisma/client";

export interface CityCoordinates {
  lat: number;
  lng: number;
  places: string[];
  food: string[];
}

/**
 * Built-in offline fallback coordinates & curated travel/food suggestions
 * so the map and stop suggestions work reliably even without external APIs.
 */
export const CITY_DIRECTORY: Record<string, CityCoordinates> = {
  delhi: {
    lat: 28.6139,
    lng: 77.209,
    places: ["India Gate", "Humayun's Tomb", "Qutub Minar", "Chandni Chowk"],
    food: ["Paranthe Wali Gali", "Chole Bhature", "Butter Chicken", "Chaat"],
  },
  "new delhi": {
    lat: 28.6139,
    lng: 77.209,
    places: ["India Gate", "Humayun's Tomb", "Lodhi Gardens"],
    food: ["Chole Bhature", "Dilli Chaat", "Kebabs"],
  },
  jaipur: {
    lat: 26.9124,
    lng: 75.7873,
    places: ["Amber Fort", "Hawa Mahal", "City Palace", "Nahargarh Fort"],
    food: ["Dal Baati Churma", "Pyaaz Kachori", "Ghewar", "Lassi at Lassiwala"],
  },
  ajmer: {
    lat: 26.4499,
    lng: 74.6399,
    places: ["Ajmer Sharif Dargah", "Ana Sagar Lake", "Adhai Din Ka Jhonpra"],
    food: ["Kadhi Kachori", "Sohan Halwa", "Mawa Kachori"],
  },
  pushkar: {
    lat: 26.4897,
    lng: 74.5511,
    places: ["Pushkar Lake & Ghats", "Brahma Temple", "Savitri Mata Ropeway"],
    food: ["Malpua", "Falafel & Street Thali", "Rose Lassi"],
  },
  udaipur: {
    lat: 24.5854,
    lng: 73.7125,
    places: ["Lake Pichola", "City Palace", "Sajjangarh Monsoon Palace", "Bagore Ki Haveli"],
    food: ["Dal Baati", "Mirchi Bada", "Kachori", "Lakeside Rooftop Thali"],
  },
  jodhpur: {
    lat: 26.2389,
    lng: 73.0243,
    places: ["Mehrangarh Fort", "Jaswant Thada", "Clock Tower Market"],
    food: ["Mirchi Vada", "Makhaniya Lassi", "Mawa Kachori"],
  },
  jaisalmer: {
    lat: 26.9157,
    lng: 70.9083,
    places: ["Jaisalmer Fort", "Sam Sand Dunes", "Patwon Ki Haveli"],
    food: ["Ker Sangri", "Ghotua Ladoo", "Bhang Lassi"],
  },
  agra: {
    lat: 27.1767,
    lng: 78.0081,
    places: ["Taj Mahal", "Agra Fort", "Mehtab Bagh"],
    food: ["Agra Petha", "Bedai & Jalebi", "Mughlai Paratha"],
  },
  goa: {
    lat: 15.2993,
    lng: 74.124,
    places: ["Fort Aguada", "Baga & Palolem Beaches", "Basilica of Bom Jesus"],
    food: ["Fish Curry Rice", "Bebinca", "Prawn Balchão", "Poi Bread"],
  },
  manali: {
    lat: 32.2432,
    lng: 77.1892,
    places: ["Solang Valley", "Hadimba Temple", "Old Manali", "Atal Tunnel"],
    food: ["Siddu", "Trout Fish", "Tibetan Thukpa", "Momos"],
  },
  shimla: {
    lat: 31.1048,
    lng: 77.1734,
    places: ["The Ridge", "Jakhoo Temple", "Mall Road"],
    food: ["Chana Madra", "Babru", "Sidu"],
  },
  mumbai: {
    lat: 19.076,
    lng: 72.8777,
    places: ["Marine Drive", "Gateway of India", "Elephanta Caves"],
    food: ["Vada Pav", "Pav Bhaji", "Bombil Fry", "Irani Chai"],
  },
  bengaluru: {
    lat: 12.9716,
    lng: 77.5946,
    places: ["Lalbagh Botanical Garden", "Cubbon Park", "Bangalore Palace"],
    food: ["Masala Dosa", "Filter Coffee", "Bisi Bele Bath"],
  },
  varanasi: {
    lat: 25.3176,
    lng: 82.9739,
    places: ["Dashashwamedh Ghat", "Kashi Vishwanath", "Sarnath"],
    food: ["Banarasi Paan", "Malaiyyo", "Kachori Sabzi", "Tamatar Chaat"],
  },
  rishikesh: {
    lat: 30.0869,
    lng: 78.2676,
    places: ["Lakshman Jhula", "Triveni Ghat", "Beatles Ashram"],
    food: ["Aloo Poori", "Ayurvedic Herbal Tea", "Café Bowls"],
  },
  patna: {
    lat: 25.5941,
    lng: 85.1376,
    places: ["Golghar", "Patna Sahib", "Bihar Museum", "Gandhi Ghat"],
    food: ["Litti Chokha", "Khaja", "Tilkut", "Sattu Paratha"],
  },
};

export function lookupCitySuggestions(locationName: string): CityCoordinates | null {
  const normalized = locationName.trim().toLowerCase();
  if (!normalized) return null;
  if (CITY_DIRECTORY[normalized]) return CITY_DIRECTORY[normalized];
  for (const [key, val] of Object.entries(CITY_DIRECTORY)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      return val;
    }
  }
  return null;
}

/**
 * Haversine distance in km between two coordinates.
 */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function estimateTravelMinutes(distanceKm: number, mode: TravelMode): number {
  const speedKmh: Record<TravelMode, number> = {
    FLIGHT: 650,
    TRAIN: 68,
    CAR_CAB: 55,
    BUS: 46,
    BIKE: 42,
    WALKING: 4.5,
  };
  const overheadMin: Record<TravelMode, number> = {
    FLIGHT: 90,
    TRAIN: 20,
    CAR_CAB: 10,
    BUS: 15,
    BIKE: 5,
    WALKING: 0,
  };
  const speed = speedKmh[mode] ?? 50;
  return Math.max(5, Math.round((distanceKm / speed) * 60 + (overheadMin[mode] ?? 0)));
}

/**
 * Rebuilds/reconciles RouteSegment records whenever stops are added, inserted,
 * reordered, or deleted inside a transaction so consecutive stops always have
 * a matching segment while preserving travel modes on unchanged pairs.
 */
export async function reconcileRouteSegments(
  tx: Prisma.TransactionClient,
  tripId: string,
  orderedStopIds?: string[]
) {
  const [stops, existingSegments] = await Promise.all([
    tx.tripStop.findMany({
      where: { tripId },
      orderBy: { orderIndex: "asc" },
    }),
    tx.routeSegment.findMany({
      where: { tripId },
    }),
  ]);

  const orderedStops = orderedStopIds
    ? orderedStopIds
        .map((id) => stops.find((s) => s.id === id))
        .filter((s): s is NonNullable<typeof s> => Boolean(s))
    : stops;

  // Batch contiguous 0..N-1 orderIndex updates in parallel
  const stopUpdates: Promise<unknown>[] = [];
  for (let i = 0; i < orderedStops.length; i++) {
    if (orderedStops[i].orderIndex !== i) {
      stopUpdates.push(
        tx.tripStop.update({
          where: { id: orderedStops[i].id },
          data: { orderIndex: i },
        })
      );
    }
  }

  const existingByPair = new Map(
    existingSegments.map((seg) => [`${seg.fromStopId}->${seg.toStopId}`, seg])
  );

  const validSegmentIds = new Set<string>();
  const toCreate: Prisma.RouteSegmentCreateManyInput[] = [];

  for (let i = 0; i < orderedStops.length - 1; i++) {
    const fromStop = orderedStops[i];
    const toStop = orderedStops[i + 1];
    const pairKey = `${fromStop.id}->${toStop.id}`;
    const existing = existingByPair.get(pairKey);

    if (existing) {
      validSegmentIds.add(existing.id);
    } else {
      const inheritedMode =
        existingSegments.find((s) => s.fromStopId === fromStop.id)?.travelMode ??
        "CAR_CAB";
      const distanceKm =
        fromStop.latitude != null &&
        fromStop.longitude != null &&
        toStop.latitude != null &&
        toStop.longitude != null
          ? haversineDistanceKm(
              fromStop.latitude,
              fromStop.longitude,
              toStop.latitude,
              toStop.longitude
            )
          : null;
      const estimatedMinutes =
        distanceKm !== null ? estimateTravelMinutes(distanceKm, inheritedMode) : null;

      toCreate.push({
        tripId,
        fromStopId: fromStop.id,
        toStopId: toStop.id,
        travelMode: inheritedMode,
        distanceKm,
        estimatedMinutes,
      });
    }
  }

  const toDelete = existingSegments
    .filter((s) => !validSegmentIds.has(s.id))
    .map((s) => s.id);

  const ops: Promise<unknown>[] = [...stopUpdates];
  if (toDelete.length > 0) {
    ops.push(tx.routeSegment.deleteMany({ where: { id: { in: toDelete } } }));
  }
  if (toCreate.length > 0) {
    ops.push(tx.routeSegment.createMany({ data: toCreate }));
  }

  if (ops.length > 0) {
    await Promise.all(ops);
  }
}
