import { describe, expect, it } from "vitest";
import {
  buildIrctcBookingUrl,
  estimateBusOption,
  estimateFlightOption,
  estimateFuelUsage,
  estimateTrainClasses,
  estimateTrainServices,
  recommendBestEffectiveMode,
} from "@/lib/trips/travel-estimator";

describe("Smart Route, Fuel & Fare Estimator", () => {
  it("calculates petrol litres, total cost, and per-person share accurately", () => {
    const fuel = estimateFuelUsage(320, {
      mileageKmPerL: 16,
      fuelPriceInrPerL: 100,
      groupSize: 4,
    });

    expect(fuel.petrolLitres).toBe(20);
    expect(fuel.totalFuelCostInr).toBe(2000);
    expect(fuel.perPersonFuelInr).toBe(500);
  });

  it("estimates fares for all Indian Railways classes and IRCTC booking link", () => {
    const classes = estimateTrainClasses(280, 3);
    const codes = classes.map((c) => c.code);
    expect(codes).toEqual(["SL", "3E", "3A", "2A", "1A", "CC", "EC"]);

    const sl = classes.find((c) => c.code === "SL")!;
    const ac1 = classes.find((c) => c.code === "1A")!;
    expect(ac1.farePerPersonInr).toBeGreaterThan(sl.farePerPersonInr);
    expect(sl.groupTotalInr).toBe(sl.farePerPersonInr * 3);
    expect(buildIrctcBookingUrl()).toContain("irctc.co.in");
  });

  it("recommends the most effective travel mode based on distance and group size", () => {
    // Long distance > 750km -> recommends Flight
    const longDist = 1400;
    const fuelLong = estimateFuelUsage(longDist, { groupSize: 4 });
    const trainLong = estimateTrainClasses(longDist, 4);
    const flightLong = estimateFlightOption("Delhi", "Bengaluru", 1740);
    const busLong = estimateBusOption(longDist);

    const recLong = recommendBestEffectiveMode({
      drivingKm: longDist,
      airKm: 1740,
      groupSize: 4,
      fuel: fuelLong,
      train3A: trainLong.find((c) => c.code === "3A")!,
      trainCC: trainLong.find((c) => c.code === "CC"),
      bus: busLong,
      flight: flightLong,
    });
    expect(recLong.bestMode).toBe("FLIGHT");

    // Medium distance 300km -> recommends Train 3A
    const medDist = 320;
    const fuelMed = estimateFuelUsage(medDist, { groupSize: 4 });
    const trainMed = estimateTrainClasses(medDist, 4);
    const flightMed = estimateFlightOption("Delhi", "Jaipur", 240);
    const busMed = estimateBusOption(medDist);

    const recMed = recommendBestEffectiveMode({
      drivingKm: medDist,
      airKm: 240,
      groupSize: 4,
      fuel: fuelMed,
      train3A: trainMed.find((c) => c.code === "3A")!,
      trainCC: trainMed.find((c) => c.code === "CC"),
      bus: busMed,
      flight: flightMed,
    });
    expect(recMed.bestMode).toBe("TRAIN");
  });

  it("lists corridor trains with train number, train name, and per-train class availability", () => {
    const services = estimateTrainServices("Delhi", "Jaipur", 280, 4);
    expect(services.length).toBeGreaterThanOrEqual(3);
    expect(services[0].trainNumber).toBeTruthy();
    expect(services[0].trainName).toBeTruthy();
    expect(services[0].classes.length).toBeGreaterThan(0);
    expect(services[0].classes[0].seatsSummary).toMatch(/AVL|RAC|GNWL/);

    // Arbitrary corridor fallback also generates valid trains
    const custom = estimateTrainServices("Shimla", "Manali", 250, 2);
    expect(custom).toHaveLength(3);
    expect(custom[0].trainNumber).toMatch(/^\d{5}$/);
  });
});
