import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { CITY_DIRECTORY } from "@/lib/trips/route-service";
import { syncTripSettlements } from "@/lib/trips/trip-service";

export const DEMO_TRIP_INVITE_CODE = "RAJ-DEMO6";

export const DEMO_USERS = [
  {
    key: "aman",
    name: "Aman Sharma",
    email: "aman@tripsplit.demo",
    avatarColor: "#2563EB",
    role: "ADMIN" as const,
  },
  {
    key: "riya",
    name: "Riya Verma",
    email: "riya@tripsplit.demo",
    avatarColor: "#EA580C",
    role: "MEMBER" as const,
  },
  {
    key: "karan",
    name: "Karan Mehta",
    email: "karan@tripsplit.demo",
    avatarColor: "#0D9488",
    role: "MEMBER" as const,
  },
  {
    key: "neha",
    name: "Neha Kapoor",
    email: "neha@tripsplit.demo",
    avatarColor: "#7C3AED",
    role: "MEMBER" as const,
  },
];

export async function ensureRajasthanDemoTrip(options?: { reset?: boolean }) {
  const passwordHash = await hashPassword("demo1234");

  const usersByKey: Record<string, { id: string; name: string; email: string; avatarColor: string }> = {};
  for (const u of DEMO_USERS) {
    const existing = await prisma.user.findUnique({ where: { email: u.email } });
    const saved = existing
      ? existing
      : await prisma.user.create({
          data: {
            name: u.name,
            email: u.email,
            passwordHash,
            avatarColor: u.avatarColor,
          },
        });
    usersByKey[u.key] = saved;
  }

  const existingTrip = await prisma.trip.findUnique({
    where: { inviteCode: DEMO_TRIP_INVITE_CODE },
  });

  if (existingTrip && !options?.reset) {
    return { trip: existingTrip, usersByKey };
  }

  if (existingTrip && options?.reset) {
    await prisma.trip.delete({ where: { id: existingTrip.id } });
  }

  // Relative to a 6-day itinerary anchored nicely
  const day1 = new Date("2026-12-01T06:00:00.000Z");
  const day2 = new Date("2026-12-02T20:00:00.000Z");
  const day3 = new Date("2026-12-03T11:30:00.000Z");
  const day4 = new Date("2026-12-04T09:00:00.000Z");
  const day5 = new Date("2026-12-05T19:00:00.000Z");
  const day6 = new Date("2026-12-06T20:00:00.000Z");

  const trip = await prisma.$transaction(async (tx) => {
    const createdTrip = await tx.trip.create({
      data: {
        name: "Rajasthan Trip (Day 1–6)",
        origin: "Delhi",
        destination: "Udaipur",
        startDate: day1,
        endDate: day6,
        baseCurrency: "INR",
        budgetMinor: 2000000, // ₹20,000
        description:
          "Official TripSplit demo scenario: Delhi → Jaipur → Ajmer → Pushkar → Udaipur with multi-modal travel, mid-trip stop insertion (Ajmer on Day 3), and late joiner Neha (Day 4).",
        inviteCode: DEMO_TRIP_INVITE_CODE,
        status: "ACTIVE",
        createdById: usersByKey.aman.id,
      },
    });

    await tx.tripInvitation.create({
      data: {
        tripId: createdTrip.id,
        code: DEMO_TRIP_INVITE_CODE,
        invitedById: usersByKey.aman.id,
        isActive: true,
      },
    });

    const amanMember = await tx.tripMember.create({
      data: {
        tripId: createdTrip.id,
        userId: usersByKey.aman.id,
        role: "ADMIN",
        status: "ACTIVE",
        joinedAt: day1,
      },
    });

    const riyaMember = await tx.tripMember.create({
      data: {
        tripId: createdTrip.id,
        userId: usersByKey.riya.id,
        role: "MEMBER",
        status: "ACTIVE",
        joinedAt: day1,
      },
    });

    const karanMember = await tx.tripMember.create({
      data: {
        tripId: createdTrip.id,
        userId: usersByKey.karan.id,
        role: "MEMBER",
        status: "ACTIVE",
        joinedAt: day1,
      },
    });

    const nehaMember = await tx.tripMember.create({
      data: {
        tripId: createdTrip.id,
        userId: usersByKey.neha.id,
        role: "MEMBER",
        status: "ACTIVE",
        joinedAt: day4, // Late joiner on Day 4!
      },
    });

    // Multi-stop route: Delhi -> Jaipur -> Ajmer -> Pushkar -> Udaipur
    const stopsData = [
      {
        orderIndex: 0,
        locationName: "Delhi",
        address: "New Delhi Railway Station (NDLS)",
        plannedArrival: day1,
        plannedDeparture: new Date("2026-12-01T06:15:00.000Z"),
        durationMinutes: 15,
        notes: "Board morning Shatabdi Express to Jaipur.",
        meta: CITY_DIRECTORY.delhi,
      },
      {
        orderIndex: 1,
        locationName: "Jaipur",
        address: "Pink City / MI Road, Jaipur",
        plannedArrival: new Date("2026-12-01T10:45:00.000Z"),
        plannedDeparture: new Date("2026-12-03T08:30:00.000Z"),
        durationMinutes: 2745,
        notes: "2 nights stay. Amber Fort, Hawa Mahal & Chokhi Dhani dinner.",
        meta: CITY_DIRECTORY.jaipur,
      },
      {
        orderIndex: 2,
        locationName: "Ajmer",
        address: "Ajmer Junction / Ana Sagar",
        plannedArrival: new Date("2026-12-03T11:00:00.000Z"),
        plannedDeparture: new Date("2026-12-03T14:30:00.000Z"),
        durationMinutes: 210,
        notes: "Added mid-trip on Day 3 between Jaipur and Pushkar.",
        meta: CITY_DIRECTORY.ajmer,
      },
      {
        orderIndex: 3,
        locationName: "Pushkar",
        address: "Pushkar Lake & Main Bazaar",
        plannedArrival: new Date("2026-12-03T15:15:00.000Z"),
        plannedDeparture: new Date("2026-12-05T08:00:00.000Z"),
        durationMinutes: 2445,
        notes: "Neha joins here on Day 4 morning! Rent scooters for Savitri hill & ghats.",
        meta: CITY_DIRECTORY.pushkar,
      },
      {
        orderIndex: 4,
        locationName: "Udaipur",
        address: "Lake Pichola / City Palace Area",
        plannedArrival: new Date("2026-12-05T14:00:00.000Z"),
        plannedDeparture: day6,
        durationMinutes: 1800,
        notes: "Final destination: sunset boat ride & farewell dinner before closing trip.",
        meta: CITY_DIRECTORY.udaipur,
      },
    ];

    const createdStops = [];
    for (const s of stopsData) {
      const stop = await tx.tripStop.create({
        data: {
          tripId: createdTrip.id,
          orderIndex: s.orderIndex,
          locationName: s.locationName,
          address: s.address,
          latitude: s.meta.lat,
          longitude: s.meta.lng,
          plannedArrival: s.plannedArrival,
          plannedDeparture: s.plannedDeparture,
          durationMinutes: s.durationMinutes,
          notes: s.notes,
          suggestedPlaces: JSON.stringify(s.meta.places),
          suggestedFood: JSON.stringify(s.meta.food),
        },
      });
      createdStops.push(stop);
    }

    // Segments with distinct travel modes
    await tx.routeSegment.createMany({
      data: [
        {
          tripId: createdTrip.id,
          fromStopId: createdStops[0].id,
          toStopId: createdStops[1].id,
          travelMode: "TRAIN",
          distanceKm: 280,
          estimatedMinutes: 270,
          notes: "Ajmer Shatabdi Express (EC)",
        },
        {
          tripId: createdTrip.id,
          fromStopId: createdStops[1].id,
          toStopId: createdStops[2].id,
          travelMode: "CAR_CAB",
          distanceKm: 135,
          estimatedMinutes: 150,
          notes: "Shared highway cab via NH48",
        },
        {
          tripId: createdTrip.id,
          fromStopId: createdStops[2].id,
          toStopId: createdStops[3].id,
          travelMode: "CAR_CAB",
          distanceKm: 15,
          estimatedMinutes: 40,
          notes: "Short ghat road cab to Pushkar",
        },
        {
          tripId: createdTrip.id,
          fromStopId: createdStops[3].id,
          toStopId: createdStops[4].id,
          travelMode: "BUS",
          distanceKm: 280,
          estimatedMinutes: 360,
          notes: "Deluxe AC Coach to Udaipur",
        },
      ],
    });

    // Expenses demonstrating fixed upfront, early expenses excluding Neha, and post-join shared expenses
    await tx.expense.create({
      data: {
        tripId: createdTrip.id,
        title: "Jaipur Heritage Hotel Booking",
        amountMinor: 900000, // ₹9,000
        category: "STAY",
        expenseDate: new Date("2026-12-01T11:00:00.000Z"),
        paidByMemberId: amanMember.id,
        splitType: "EQUAL",
        isFixedPrepaid: true,
        description: "Prepaid 2-night booking for Day 1–3. Neha joined Day 4 so excluded.",
        createdById: usersByKey.aman.id,
        participants: {
          create: [
            { memberId: amanMember.id, shareMinor: 300000 },
            { memberId: riyaMember.id, shareMinor: 300000 },
            { memberId: karanMember.id, shareMinor: 300000 },
          ],
        },
      },
    });

    await tx.expense.create({
      data: {
        tripId: createdTrip.id,
        title: "Dinner in Jaipur (Chokhi Dhani)",
        amountMinor: 240000, // ₹2,400
        category: "FOOD",
        expenseDate: day2,
        paidByMemberId: riyaMember.id,
        splitType: "EQUAL",
        isFixedPrepaid: false,
        description: "Day 2 traditional Rajasthani thali dinner among Aman, Riya & Karan.",
        createdById: usersByKey.riya.id,
        participants: {
          create: [
            { memberId: amanMember.id, shareMinor: 80000 },
            { memberId: riyaMember.id, shareMinor: 80000 },
            { memberId: karanMember.id, shareMinor: 80000 },
          ],
        },
      },
    });

    await tx.expense.create({
      data: {
        tripId: createdTrip.id,
        title: "Ajmer Café & Chai Stop",
        amountMinor: 60000, // ₹600
        category: "FOOD",
        expenseDate: day3,
        paidByMemberId: amanMember.id,
        splitType: "EQUAL",
        isFixedPrepaid: false,
        description: "Day 3 stopover snacks & Kadhi Kachori in Ajmer.",
        createdById: usersByKey.aman.id,
        participants: {
          create: [
            { memberId: amanMember.id, shareMinor: 20000 },
            { memberId: riyaMember.id, shareMinor: 20000 },
            { memberId: karanMember.id, shareMinor: 20000 },
          ],
        },
      },
    });

    await tx.expense.create({
      data: {
        tripId: createdTrip.id,
        title: "Pushkar Scooter Rental",
        amountMinor: 120000, // ₹1,200
        category: "TRANSPORT",
        expenseDate: new Date("2026-12-04T11:00:00.000Z"),
        paidByMemberId: karanMember.id,
        splitType: "EQUAL",
        isFixedPrepaid: false,
        description: "Day 4 rental split equally among all 4 members including late joiner Neha.",
        createdById: usersByKey.karan.id,
        participants: {
          create: [
            { memberId: amanMember.id, shareMinor: 30000 },
            { memberId: riyaMember.id, shareMinor: 30000 },
            { memberId: karanMember.id, shareMinor: 30000 },
            { memberId: nehaMember.id, shareMinor: 30000 },
          ],
        },
      },
    });

    await tx.expense.create({
      data: {
        tripId: createdTrip.id,
        title: "Udaipur Lake Pichola Boat & Dinner",
        amountMinor: 200000, // ₹2,000
        category: "ACTIVITIES",
        expenseDate: day5,
        paidByMemberId: riyaMember.id,
        splitType: "EQUAL",
        isFixedPrepaid: false,
        description: "Day 5 sunset boat cruise and rooftop dinner for all 4 travelers.",
        createdById: usersByKey.riya.id,
        participants: {
          create: [
            { memberId: amanMember.id, shareMinor: 50000 },
            { memberId: riyaMember.id, shareMinor: 50000 },
            { memberId: karanMember.id, shareMinor: 50000 },
            { memberId: nehaMember.id, shareMinor: 50000 },
          ],
        },
      },
    });

    await syncTripSettlements(tx, createdTrip.id);

    await tx.activityLog.createMany({
      data: [
        {
          tripId: createdTrip.id,
          actorId: usersByKey.aman.id,
          action: "TRIP_CREATED",
          summary: "Aman Sharma created Rajasthan Trip (Day 1–6) and invited Riya & Karan",
          createdAt: day1,
        },
        {
          tripId: createdTrip.id,
          actorId: usersByKey.aman.id,
          action: "EXPENSE_ADDED",
          summary: "Aman added Jaipur Heritage Hotel Booking (₹9,000) as a fixed prepaid expense",
          createdAt: new Date("2026-12-01T11:05:00.000Z"),
        },
        {
          tripId: createdTrip.id,
          actorId: usersByKey.riya.id,
          action: "EXPENSE_ADDED",
          summary: "Riya paid ₹2,400 for Dinner in Jaipur (Chokhi Dhani)",
          createdAt: day2,
        },
        {
          tripId: createdTrip.id,
          actorId: usersByKey.aman.id,
          action: "STOP_ADDED",
          summary: "Group inserted new stop Ajmer between Jaipur and Pushkar",
          createdAt: day3,
        },
        {
          tripId: createdTrip.id,
          actorId: usersByKey.neha.id,
          action: "MEMBER_JOINED",
          summary: "Neha Kapoor joined mid-trip on Day 4 via invite link (exempt from Day 1–3 expenses)",
          createdAt: day4,
        },
        {
          tripId: createdTrip.id,
          actorId: usersByKey.karan.id,
          action: "EXPENSE_ADDED",
          summary: "Karan paid ₹1,200 for Pushkar Scooter Rental split among all 4 members",
          createdAt: new Date("2026-12-04T11:05:00.000Z"),
        },
      ],
    });

    return createdTrip;
  });

  return { trip, usersByKey };
}
