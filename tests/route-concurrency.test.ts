import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PrismaPGlite } from "pglite-prisma-adapter";
import { PrismaClient } from "@prisma/client";
import { reconcileRouteSegments } from "@/lib/trips/route-service";
import { bumpTripVersion } from "@/lib/trips/trip-service";
import { ApiError } from "@/lib/api-errors";

let db: PGlite;
let testPrisma: PrismaClient;

beforeAll(async () => {
  db = new PGlite(); // in-memory isolated PostgreSQL instance
  await db.waitReady;

  const migrationPath = path.resolve(
    process.cwd(),
    "prisma/migrations/0001_init/migration.sql"
  );
  const sql = fs.readFileSync(migrationPath, "utf8").replace(/^\uFEFF/, "");
  await db.exec(sql);

  const adapter = new PrismaPGlite(db);
  testPrisma = new PrismaClient({ adapter });
  await testPrisma.$connect();
});

afterAll(async () => {
  await testPrisma?.$disconnect();
  await db?.close();
});

describe("Route Insertion & Optimistic Concurrency Control (PostgreSQL Integration)", () => {
  it("11. Adding a stop between existing stops updates route order and segments cleanly", async () => {
    const user = await testPrisma.user.create({
      data: {
        name: "Aman",
        email: "aman-route-test@example.com",
        passwordHash: "hash",
      },
    });

    const trip = await testPrisma.trip.create({
      data: {
        name: "Rajasthan Test",
        origin: "Delhi",
        destination: "Pushkar",
        startDate: new Date("2026-12-01T00:00:00Z"),
        endDate: new Date("2026-12-06T00:00:00Z"),
        inviteCode: "TEST-ROUTE1",
        createdById: user.id,
      },
    });

    const delhi = await testPrisma.tripStop.create({
      data: { tripId: trip.id, orderIndex: 0, locationName: "Delhi" },
    });
    const jaipur = await testPrisma.tripStop.create({
      data: { tripId: trip.id, orderIndex: 1, locationName: "Jaipur" },
    });
    const pushkar = await testPrisma.tripStop.create({
      data: { tripId: trip.id, orderIndex: 2, locationName: "Pushkar" },
    });

    await testPrisma.routeSegment.createMany({
      data: [
        {
          tripId: trip.id,
          fromStopId: delhi.id,
          toStopId: jaipur.id,
          travelMode: "TRAIN",
        },
        {
          tripId: trip.id,
          fromStopId: jaipur.id,
          toStopId: pushkar.id,
          travelMode: "CAR_CAB",
        },
      ],
    });

    // Insert Ajmer between Jaipur (index 1) and Pushkar (index 2)
    await testPrisma.$transaction(async (tx) => {
      await tx.tripStop.update({
        where: { id: pushkar.id },
        data: { orderIndex: 3 },
      });
      await tx.tripStop.create({
        data: { tripId: trip.id, orderIndex: 2, locationName: "Ajmer" },
      });
      await reconcileRouteSegments(tx, trip.id);
    });

    const updatedStops = await testPrisma.tripStop.findMany({
      where: { tripId: trip.id },
      orderBy: { orderIndex: "asc" },
    });
    expect(updatedStops.map((s) => s.locationName)).toEqual([
      "Delhi",
      "Jaipur",
      "Ajmer",
      "Pushkar",
    ]);

    const updatedSegments = await testPrisma.routeSegment.findMany({
      where: { tripId: trip.id },
      include: { fromStop: true, toStop: true },
    });
    const pairs = updatedSegments.map(
      (seg) => `${seg.fromStop.locationName}->${seg.toStop.locationName}:${seg.travelMode}`
    );
    expect(pairs).toContain("Delhi->Jaipur:TRAIN");
    expect(pairs).toContain("Jaipur->Ajmer:CAR_CAB");
    expect(pairs).toContain("Ajmer->Pushkar:CAR_CAB");
    expect(updatedSegments).toHaveLength(3);
  });

  it("12. Concurrent trip updates with stale version fail with 409 Conflict instead of silently overwriting", async () => {
    const user = await testPrisma.user.create({
      data: {
        name: "Riya",
        email: "riya-conc-test@example.com",
        passwordHash: "hash",
      },
    });

    const trip = await testPrisma.trip.create({
      data: {
        name: "Concurrent Trip",
        origin: "Delhi",
        destination: "Goa",
        startDate: new Date("2026-12-01T00:00:00Z"),
        endDate: new Date("2026-12-05T00:00:00Z"),
        inviteCode: "TEST-CONC1",
        createdById: user.id,
        version: 1,
      },
    });

    // First collaborator updates at version 1 -> succeeds and bumps to 2
    const nextVersion = await testPrisma.$transaction((tx) =>
      bumpTripVersion(tx, trip.id, 1)
    );
    expect(nextVersion).toBe(2);

    // Second collaborator tries to update still holding stale version 1 -> rejected!
    await expect(
      testPrisma.$transaction((tx) => bumpTripVersion(tx, trip.id, 1))
    ).rejects.toThrowError(ApiError);

    try {
      await testPrisma.$transaction((tx) => bumpTripVersion(tx, trip.id, 1));
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).status).toBe(409);
      expect((err as ApiError).code).toBe("VERSION_CONFLICT");
    }
  });

  it("13. Deleting an intermediate stop and reordering stops keeps orderIndex and segments consistent", async () => {
    const user = await testPrisma.user.create({
      data: {
        name: "Karan",
        email: "karan-del-test@example.com",
        passwordHash: "hash",
      },
    });

    const trip = await testPrisma.trip.create({
      data: {
        name: "Stop Stitch Test",
        origin: "Delhi",
        destination: "Udaipur",
        startDate: new Date("2026-12-01T00:00:00Z"),
        endDate: new Date("2026-12-06T00:00:00Z"),
        inviteCode: "TEST-STITCH",
        createdById: user.id,
      },
    });

    const s0 = await testPrisma.tripStop.create({
      data: { tripId: trip.id, orderIndex: 0, locationName: "Delhi" },
    });
    const s1 = await testPrisma.tripStop.create({
      data: { tripId: trip.id, orderIndex: 1, locationName: "Jaipur" },
    });
    const s2 = await testPrisma.tripStop.create({
      data: { tripId: trip.id, orderIndex: 2, locationName: "Udaipur" },
    });

    await testPrisma.$transaction((tx) => reconcileRouteSegments(tx, trip.id));

    // Delete middle stop Jaipur -> should leave Delhi (0) and Udaipur (1) stitched by 1 segment
    await testPrisma.$transaction(async (tx) => {
      await tx.tripStop.delete({ where: { id: s1.id } });
      await reconcileRouteSegments(tx, trip.id);
    });

    const stopsAfterDelete = await testPrisma.tripStop.findMany({
      where: { tripId: trip.id },
      orderBy: { orderIndex: "asc" },
    });
    expect(stopsAfterDelete.map((s) => [s.orderIndex, s.locationName])).toEqual([
      [0, "Delhi"],
      [1, "Udaipur"],
    ]);

    const segs = await testPrisma.routeSegment.findMany({
      where: { tripId: trip.id },
    });
    expect(segs).toHaveLength(1);
    expect(segs[0].fromStopId).toBe(s0.id);
    expect(segs[0].toStopId).toBe(s2.id);
  });
});
