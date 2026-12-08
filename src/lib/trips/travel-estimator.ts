export type TrainClassCode = "SL" | "3E" | "3A" | "2A" | "1A" | "CC" | "EC";

export interface TrainClassEstimate {
  code: TrainClassCode;
  name: string;
  farePerPersonInr: number;
  groupTotalInr: number;
  availabilityStatus: "AVAILABLE" | "LIMITED" | "WAITLIST_RISK";
  availabilityLabel: string;
  indicativeSeatsText: string;
}

export interface FuelEstimate {
  distanceKm: number;
  mileageKmPerL: number;
  fuelPriceInrPerL: number;
  petrolLitres: number;
  totalFuelCostInr: number;
  perPersonFuelInr: number;
  estimatedDriveMinutes: number;
}

export interface FlightEstimate {
  airDistanceKm: number;
  estimatedMinutes: number;
  minFareInr: number;
  maxFareInr: number;
  avgFareInr: number;
  searchUrl: string;
}

export interface BusEstimate {
  distanceKm: number;
  estimatedMinutes: number;
  minFareInr: number;
  maxFareInr: number;
  avgFareInr: number;
}

export interface ModeRecommendation {
  bestMode: "CAR_CAB" | "TRAIN" | "BUS" | "FLIGHT" | "BIKE";
  title: string;
  reason: string;
  estimatedCostPerPersonInr: number;
  estimatedMinutes: number;
}

const TRAIN_CLASS_META: Array<{
  code: TrainClassCode;
  name: string;
  baseInr: number;
  perKmInr: number;
  minFareInr: number;
}> = [
  { code: "SL", name: "Sleeper (SL)", baseInr: 145, perKmInr: 0.62, minFareInr: 175 },
  { code: "3E", name: "AC 3 Economy (3E)", baseInr: 320, perKmInr: 1.45, minFareInr: 440 },
  { code: "3A", name: "AC 3 Tier (3A)", baseInr: 390, perKmInr: 1.72, minFareInr: 505 },
  { code: "2A", name: "AC 2 Tier (2A)", baseInr: 560, perKmInr: 2.55, minFareInr: 710 },
  { code: "1A", name: "First AC (1A)", baseInr: 950, perKmInr: 4.35, minFareInr: 1180 },
  { code: "CC", name: "AC Chair Car (CC)", baseInr: 280, perKmInr: 1.4, minFareInr: 365 },
  { code: "EC", name: "Exec. Chair Car (EC)", baseInr: 590, perKmInr: 2.85, minFareInr: 750 },
];

/**
 * Deterministic Indian Railways distance-slab fare estimator for all major classes.
 * Availability outlook is indicative based on days until departure (never fabricated as live IRCTC data).
 */
export function estimateTrainClasses(
  distanceKm: number,
  groupSize = 1,
  travelDateIso?: string
): TrainClassEstimate[] {
  const safeKm = Math.max(10, distanceKm);
  const safeGroup = Math.max(1, groupSize);

  let daysUntil = 14;
  if (travelDateIso) {
    const dt = new Date(travelDateIso);
    if (!Number.isNaN(dt.getTime())) {
      daysUntil = Math.round((dt.getTime() - Date.now()) / 86400_000);
    }
  }

  return TRAIN_CLASS_META.map((cls) => {
    const raw = cls.baseInr + safeKm * cls.perKmInr;
    const farePerPersonInr = Math.max(
      cls.minFareInr,
      Math.round(raw / 5) * 5
    );

    let availabilityStatus: TrainClassEstimate["availabilityStatus"] = "AVAILABLE";
    let availabilityLabel = "Likely Available";
    let indicativeSeatsText = "Good booking window";

    if (daysUntil <= 2) {
      if (cls.code === "SL" || cls.code === "3A" || cls.code === "3E") {
        availabilityStatus = "WAITLIST_RISK";
        availabilityLabel = "WL / Tatkal Likely";
        indicativeSeatsText = "Short notice — check Tatkal/Current";
      } else {
        availabilityStatus = "LIMITED";
        availabilityLabel = "Limited Seats";
        indicativeSeatsText = "Few berths likely left";
      }
    } else if (daysUntil <= 7) {
      if (cls.code === "SL" || cls.code === "3A") {
        availabilityStatus = "LIMITED";
        availabilityLabel = "RAC / Limited";
        indicativeSeatsText = "Moderate demand window";
      }
    }

    return {
      code: cls.code,
      name: cls.name,
      farePerPersonInr,
      groupTotalInr: farePerPersonInr * safeGroup,
      availabilityStatus,
      availabilityLabel,
      indicativeSeatsText,
    };
  });
}

export function estimateFuelUsage(
  distanceKm: number,
  options?: {
    mileageKmPerL?: number;
    fuelPriceInrPerL?: number;
    groupSize?: number;
    durationMinutes?: number;
  }
): FuelEstimate {
  const mileageKmPerL = Math.max(1, options?.mileageKmPerL ?? 16);
  const fuelPriceInrPerL = Math.max(1, options?.fuelPriceInrPerL ?? 102);
  const groupSize = Math.max(1, options?.groupSize ?? 1);

  const petrolLitres = Math.round((distanceKm / mileageKmPerL) * 100) / 100;
  const totalFuelCostInr = Math.round(petrolLitres * fuelPriceInrPerL);
  const perPersonFuelInr = Math.round(totalFuelCostInr / groupSize);
  const estimatedDriveMinutes =
    options?.durationMinutes ?? Math.max(15, Math.round((distanceKm / 55) * 60));

  return {
    distanceKm: Math.round(distanceKm * 10) / 10,
    mileageKmPerL,
    fuelPriceInrPerL,
    petrolLitres,
    totalFuelCostInr,
    perPersonFuelInr,
    estimatedDriveMinutes,
  };
}

export function estimateFlightOption(
  fromName: string,
  toName: string,
  airDistanceKm: number
): FlightEstimate {
  const safeAirKm = Math.max(50, airDistanceKm);
  const estimatedMinutes = Math.round((safeAirKm / 680) * 60 + 95); // flight + airport buffer
  const baseMin = Math.round((2400 + safeAirKm * 3.4) / 50) * 50;
  const baseMax = Math.round((3800 + safeAirKm * 5.8) / 50) * 50;
  const avgFareInr = Math.round((baseMin + baseMax) / 2);

  const q = encodeURIComponent(`Flights from ${fromName} to ${toName}`);
  const searchUrl = `https://www.google.com/travel/flights?q=${q}`;

  return {
    airDistanceKm: Math.round(safeAirKm * 10) / 10,
    estimatedMinutes,
    minFareInr: baseMin,
    maxFareInr: baseMax,
    avgFareInr,
    searchUrl,
  };
}

export function estimateBusOption(
  drivingDistanceKm: number,
  driveMinutes?: number
): BusEstimate {
  const safeKm = Math.max(15, drivingDistanceKm);
  const estimatedMinutes = driveMinutes
    ? Math.round(driveMinutes * 1.18)
    : Math.round((safeKm / 46) * 60 + 15);
  const minFareInr = Math.max(120, Math.round((safeKm * 1.45) / 10) * 10);
  const maxFareInr = Math.max(200, Math.round((safeKm * 2.55) / 10) * 10);
  const avgFareInr = Math.round((minFareInr + maxFareInr) / 2);

  return {
    distanceKm: Math.round(safeKm * 10) / 10,
    estimatedMinutes,
    minFareInr,
    maxFareInr,
    avgFareInr,
  };
}

export function buildIrctcBookingUrl(): string {
  return "https://www.irctc.co.in/nget/train-search";
}

export function recommendBestEffectiveMode(params: {
  drivingKm: number;
  airKm: number;
  groupSize: number;
  fuel: FuelEstimate;
  train3A: TrainClassEstimate;
  trainCC?: TrainClassEstimate;
  bus: BusEstimate;
  flight: FlightEstimate;
}): ModeRecommendation {
  const { drivingKm, groupSize, fuel, train3A, trainCC, bus, flight } = params;

  if (drivingKm <= 45) {
    return {
      bestMode: "CAR_CAB",
      title: "Road / Cab or Two-Wheeler",
      reason: `Short ${drivingKm} km hop (${fuel.petrolLitres} L petrol, ~₹${fuel.perPersonFuelInr}/person). Door-to-door road travel is fastest and most flexible.`,
      estimatedCostPerPersonInr: fuel.perPersonFuelInr,
      estimatedMinutes: fuel.estimatedDriveMinutes,
    };
  }

  if (drivingKm <= 220) {
    if (groupSize >= 3 && fuel.perPersonFuelInr <= (trainCC?.farePerPersonInr ?? bus.avgFareInr)) {
      return {
        bestMode: "CAR_CAB",
        title: "Shared Car / Cab (Best Value & Flexibility)",
        reason: `Splitting ${fuel.petrolLitres} L petrol across ${groupSize} travelers brings fuel cost to ₹${fuel.perPersonFuelInr}/person with direct door-to-door convenience.`,
        estimatedCostPerPersonInr: fuel.perPersonFuelInr,
        estimatedMinutes: fuel.estimatedDriveMinutes,
      };
    }
    const dayTrain = trainCC ?? train3A;
    return {
      bestMode: "TRAIN",
      title: `Train (${dayTrain.code}) or Highway Bus`,
      reason: `For ${drivingKm} km, ${dayTrain.name} (~₹${dayTrain.farePerPersonInr}/person) avoids highway fatigue and stays highly economical.`,
      estimatedCostPerPersonInr: dayTrain.farePerPersonInr,
      estimatedMinutes: Math.max(45, Math.round((drivingKm / 65) * 60 + 20)),
    };
  }

  if (drivingKm <= 750) {
    return {
      bestMode: "TRAIN",
      title: `Train (${train3A.code}) — Best Cost-to-Comfort Ratio`,
      reason: `Over ${drivingKm} km, AC 3 Tier (~₹${train3A.farePerPersonInr}/person) beats road fuel/fatigue and saves ~₹${Math.max(0, flight.avgFareInr - train3A.farePerPersonInr)}/person vs flying.`,
      estimatedCostPerPersonInr: train3A.farePerPersonInr,
      estimatedMinutes: Math.max(90, Math.round((drivingKm / 68) * 60 + 25)),
    };
  }

  return {
    bestMode: "FLIGHT",
    title: "Flight (Best Time-Effective Route)",
    reason: `At ${drivingKm} km by road, flying saves significant travel time (~${Math.round(flight.estimatedMinutes / 60)}h total vs ~${Math.round(fuel.estimatedDriveMinutes / 60)}h driving).`,
    estimatedCostPerPersonInr: flight.avgFareInr,
    estimatedMinutes: flight.estimatedMinutes,
  };
}
