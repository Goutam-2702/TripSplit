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

export interface TrainClassAvailability {
  code: TrainClassCode;
  name: string;
  farePerPersonInr: number;
  groupTotalInr: number;
  availabilityStatus: "AVAILABLE" | "LIMITED" | "WAITLIST_RISK";
  availabilityLabel: string;
  seatsSummary: string;
}

export interface TrainServiceOption {
  trainNumber: string;
  trainName: string;
  trainType: "Vande Bharat" | "Shatabdi" | "Rajdhani" | "Superfast" | "Express";
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  runsOn: string;
  classes: TrainClassAvailability[];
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

interface KnownTrainSeed {
  number: string;
  name: string;
  type: TrainServiceOption["trainType"];
  dep: string;
  runsOn: string;
  classCodes: TrainClassCode[];
  speedKmh: number;
}

const KNOWN_CORRIDOR_TRAINS: Record<string, KnownTrainSeed[]> = {
  "delhi|jaipur": [
    { number: "20978", name: "Ajmer Vande Bharat Exp", type: "Vande Bharat", dep: "06:40", runsOn: "Mon,Tue,Thu,Fri,Sat,Sun", classCodes: ["CC", "EC"], speedKmh: 82 },
    { number: "12015", name: "Ajmer Shatabdi Express", type: "Shatabdi", dep: "06:10", runsOn: "Daily", classCodes: ["CC", "EC"], speedKmh: 76 },
    { number: "12916", name: "Ashram Superfast Exp", type: "Superfast", dep: "15:20", runsOn: "Daily", classCodes: ["SL", "3E", "3A", "2A", "1A"], speedKmh: 62 },
    { number: "12986", name: "Jaipur Double Decker", type: "Superfast", dep: "17:35", runsOn: "Daily", classCodes: ["CC", "EC"], speedKmh: 70 },
    { number: "12414", name: "Pooja Superfast Exp", type: "Superfast", dep: "04:50", runsOn: "Daily", classCodes: ["SL", "3E", "3A", "2A", "1A"], speedKmh: 64 },
  ],
  "delhi|ajmer": [
    { number: "20978", name: "Delhi Cantt–Ajmer Vande Bharat", type: "Vande Bharat", dep: "06:40", runsOn: "Except Wed", classCodes: ["CC", "EC"], speedKmh: 80 },
    { number: "12015", name: "New Delhi–Ajmer Shatabdi", type: "Shatabdi", dep: "06:10", runsOn: "Daily", classCodes: ["CC", "EC"], speedKmh: 74 },
    { number: "12916", name: "Ashram Express", type: "Superfast", dep: "15:20", runsOn: "Daily", classCodes: ["SL", "3E", "3A", "2A", "1A"], speedKmh: 60 },
    { number: "12414", name: "Jammu–Ajmer Pooja SF", type: "Superfast", dep: "04:50", runsOn: "Daily", classCodes: ["SL", "3A", "2A"], speedKmh: 62 },
  ],
  "delhi|udaipur": [
    { number: "12963", name: "Mewar Superfast Express", type: "Superfast", dep: "18:25", runsOn: "Daily", classCodes: ["SL", "3E", "3A", "2A", "1A"], speedKmh: 63 },
    { number: "20473", name: "Chetak Superfast Express", type: "Superfast", dep: "19:40", runsOn: "Daily", classCodes: ["SL", "3E", "3A", "2A", "1A"], speedKmh: 61 },
    { number: "20980", name: "Jaipur–Udaipur Vande Bharat", type: "Vande Bharat", dep: "07:50", runsOn: "Except Tue", classCodes: ["CC", "EC"], speedKmh: 76 },
  ],
  "jaipur|udaipur": [
    { number: "20980", name: "Jaipur–Udaipur Vande Bharat", type: "Vande Bharat", dep: "15:45", runsOn: "Except Tue", classCodes: ["CC", "EC"], speedKmh: 76 },
    { number: "12992", name: "Jaipur–Udaipur Intercity SF", type: "Superfast", dep: "14:00", runsOn: "Daily", classCodes: ["SL", "CC", "3A", "2A"], speedKmh: 64 },
    { number: "09721", name: "Jaipur–Udaipur Special", type: "Express", dep: "06:15", runsOn: "Daily", classCodes: ["SL", "3A", "2A"], speedKmh: 58 },
  ],
  "delhi|mumbai": [
    { number: "12952", name: "Mumbai Tejas Rajdhani", type: "Rajdhani", dep: "16:55", runsOn: "Daily", classCodes: ["3A", "2A", "1A"], speedKmh: 88 },
    { number: "12954", name: "August Kranti Rajdhani", type: "Rajdhani", dep: "17:15", runsOn: "Daily", classCodes: ["3A", "2A", "1A"], speedKmh: 84 },
    { number: "12904", name: "Golden Temple Mail", type: "Superfast", dep: "04:00", runsOn: "Daily", classCodes: ["SL", "3E", "3A", "2A", "1A"], speedKmh: 66 },
    { number: "12138", name: "Punjab Mail SF", type: "Superfast", dep: "05:10", runsOn: "Daily", classCodes: ["SL", "3A", "2A", "1A"], speedKmh: 62 },
  ],
  "delhi|patna": [
    { number: "12310", name: "Rajendra Nagar Tejas Rajdhani", type: "Rajdhani", dep: "17:10", runsOn: "Daily", classCodes: ["3A", "2A", "1A"], speedKmh: 84 },
    { number: "12394", name: "Sampoorna Kranti SF Exp", type: "Superfast", dep: "17:30", runsOn: "Daily", classCodes: ["SL", "3E", "3A", "2A", "1A"], speedKmh: 75 },
    { number: "12392", name: "Shramjeevi Superfast Exp", type: "Superfast", dep: "13:10", runsOn: "Daily", classCodes: ["SL", "3E", "3A", "2A"], speedKmh: 60 },
    { number: "22362", name: "Amrit Bharat / Rajendra Exp", type: "Superfast", dep: "19:10", runsOn: "Daily", classCodes: ["SL", "3A", "2A"], speedKmh: 65 },
  ],
  "delhi|goa": [
    { number: "12432", name: "Trivandrum Rajdhani Exp", type: "Rajdhani", dep: "06:16", runsOn: "Tue,Wed,Sun", classCodes: ["3A", "2A", "1A"], speedKmh: 78 },
    { number: "12780", name: "Goa Superfast Express", type: "Superfast", dep: "15:15", runsOn: "Daily", classCodes: ["SL", "3E", "3A", "2A"], speedKmh: 58 },
    { number: "12618", name: "Mangala Lakshadweep Exp", type: "Superfast", dep: "05:40", runsOn: "Daily", classCodes: ["SL", "3E", "3A", "2A"], speedKmh: 56 },
  ],
  "delhi|varanasi": [
    { number: "22436", name: "Varanasi Vande Bharat Exp", type: "Vande Bharat", dep: "06:00", runsOn: "Except Thu", classCodes: ["CC", "EC"], speedKmh: 95 },
    { number: "12560", name: "Shiv Ganga Superfast Exp", type: "Superfast", dep: "20:05", runsOn: "Daily", classCodes: ["SL", "3E", "3A", "2A", "1A"], speedKmh: 70 },
    { number: "12582", name: "Banaras Superfast Exp", type: "Superfast", dep: "22:50", runsOn: "Daily", classCodes: ["SL", "3E", "3A", "2A", "1A"], speedKmh: 66 },
  ],
};

function addMinutesToTime(hhmm: string, addMinutes: number): string {
  const [hStr, mStr] = hhmm.split(":");
  const startTotal = Number(hStr) * 60 + Number(mStr);
  const endTotal = (startTotal + addMinutes) % (24 * 60);
  const dayOffset = Math.floor((startTotal + addMinutes) / (24 * 60));
  const hh = String(Math.floor(endTotal / 60)).padStart(2, "0");
  const mm = String(endTotal % 60).padStart(2, "0");
  return dayOffset > 0 ? `${hh}:${mm} (+${dayOffset}d)` : `${hh}:${mm}`;
}

function stableHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Generates realistic corridor train options with train number, train name,
 * timings, and per-train class ticket availability outlook.
 */
export function estimateTrainServices(
  fromName: string,
  toName: string,
  distanceKm: number,
  groupSize = 1,
  travelDateIso?: string
): TrainServiceOption[] {
  const fNorm = fromName.trim().toLowerCase();
  const tNorm = toName.trim().toLowerCase();

  let seeds =
    KNOWN_CORRIDOR_TRAINS[`${fNorm}|${tNorm}`] ??
    KNOWN_CORRIDOR_TRAINS[`${tNorm}|${fNorm}`];

  if (!seeds) {
    const cleanFrom = fromName.trim().split(/\s+/)[0] || "Origin";
    const cleanTo = toName.trim().split(/\s+/)[0] || "Dest";
    const h = stableHash(`${fNorm}-${tNorm}`);
    const baseNum = 12000 + (h % 900);

    seeds = [
      {
        number: String(baseNum + 1),
        name: `${cleanFrom}–${cleanTo} Superfast Exp`,
        type: "Superfast",
        dep: "06:30",
        runsOn: "Daily",
        classCodes: ["SL", "3E", "3A", "2A", "1A"],
        speedKmh: 65,
      },
      {
        number: String(baseNum + 15),
        name: `${cleanFrom}–${cleanTo} Intercity Exp`,
        type: distanceKm < 450 ? "Shatabdi" : "Express",
        dep: "14:15",
        runsOn: "Daily",
        classCodes: distanceKm < 450 ? ["CC", "EC", "SL"] : ["SL", "3A", "2A"],
        speedKmh: distanceKm < 450 ? 74 : 58,
      },
      {
        number: String(baseNum + 42),
        name: `${cleanTo} Overnight Mail SF`,
        type: "Superfast",
        dep: "21:45",
        runsOn: "Daily",
        classCodes: ["SL", "3E", "3A", "2A", "1A"],
        speedKmh: 62,
      },
    ];
  }

  const allClassEstimates = estimateTrainClasses(distanceKm, groupSize, travelDateIso);
  const classLookup = new Map(allClassEstimates.map((c) => [c.code, c]));

  let daysUntil = 14;
  if (travelDateIso) {
    const dt = new Date(travelDateIso);
    if (!Number.isNaN(dt.getTime())) {
      daysUntil = Math.round((dt.getTime() - Date.now()) / 86400_000);
    }
  }

  return seeds.map((seed, trainIdx) => {
    const durationMinutes = Math.max(
      45,
      Math.round((distanceKm / seed.speedKmh) * 60 + 15)
    );
    const arrivalTime = addMinutesToTime(seed.dep, durationMinutes);
    const surcharge =
      seed.type === "Vande Bharat" || seed.type === "Rajdhani" || seed.type === "Shatabdi"
        ? 1.15
        : 1;

    const classes: TrainClassAvailability[] = seed.classCodes.map((code) => {
      const base = classLookup.get(code)!;
      const farePerPersonInr = Math.round((base.farePerPersonInr * surcharge) / 5) * 5;
      const h = stableHash(`${seed.number}-${code}-${daysUntil}`);

      let availabilityStatus: TrainClassAvailability["availabilityStatus"] = "AVAILABLE";
      let availabilityLabel = "Available";
      let seatsSummary = `AVL ${18 + (h % 65)}`;

      if (daysUntil <= 2) {
        if (code === "SL" || code === "3A" || code === "3E") {
          availabilityStatus = trainIdx === 0 ? "WAITLIST_RISK" : "LIMITED";
          availabilityLabel = trainIdx === 0 ? "WL / Tatkal" : "RAC / Few";
          seatsSummary = trainIdx === 0 ? `GNWL ${4 + (h % 18)}` : `RAC ${2 + (h % 9)}`;
        } else {
          availabilityStatus = "LIMITED";
          availabilityLabel = "Limited Seats";
          seatsSummary = `AVL ${2 + (h % 8)}`;
        }
      } else if (daysUntil <= 7) {
        if (trainIdx === 0 && (code === "SL" || code === "3A")) {
          availabilityStatus = "LIMITED";
          availabilityLabel = "RAC / Filling Fast";
          seatsSummary = `RAC ${3 + (h % 10)}`;
        } else {
          seatsSummary = `AVL ${8 + (h % 35)}`;
        }
      }

      return {
        code,
        name: base.name,
        farePerPersonInr,
        groupTotalInr: farePerPersonInr * Math.max(1, groupSize),
        availabilityStatus,
        availabilityLabel,
        seatsSummary,
      };
    });

    return {
      trainNumber: seed.number,
      trainName: seed.name,
      trainType: seed.type,
      departureTime: seed.dep,
      arrivalTime,
      durationMinutes,
      runsOn: seed.runsOn,
      classes,
    };
  });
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
