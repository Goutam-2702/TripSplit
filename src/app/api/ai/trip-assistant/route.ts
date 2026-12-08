import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-errors";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getHydratedTrip } from "@/lib/trips/trip-service";
import { formatMinorCurrency } from "@/lib/utils";
import {
  answerTripDoubt,
  generateFullAiTripPlan,
  type TripContextSnapshot,
} from "@/lib/ai/groq-planner";
import { prisma } from "@/lib/prisma";

const requestSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("chat"),
    question: z.string().trim().min(2, "Please enter a question").max(1200),
    tripId: z.string().optional(),
    history: z
      .array(
        z.object({
          role: z.enum(["user", "assistant"]),
          content: z.string().max(2500),
        })
      )
      .max(10)
      .optional(),
  }),
  z.object({
    mode: z.literal("plan"),
    origin: z.string().trim().min(2, "Origin is required").max(100),
    destination: z.string().trim().min(2, "Destination is required").max(100),
    days: z.coerce.number().int().min(1).max(21).default(5),
    travelers: z.coerce.number().int().min(1).max(30).default(4),
    budgetInr: z.coerce.number().positive().optional().nullable(),
    style: z
      .enum(["Backpacker", "Balanced", "Comfort", "Adventure"])
      .default("Balanced"),
    interests: z.string().trim().max(400).optional(),
  }),
]);

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const limit = checkRateLimit(`ai:${ip}`, {
      maxRequests: 25,
      windowMs: 60_000,
    });
    if (!limit.allowed) {
      throw new ApiError(
        429,
        `Too many AI requests. Please wait ${limit.retryAfterSeconds}s.`,
        "RATE_LIMITED"
      );
    }

    const body = await req.json();
    const data = requestSchema.parse(body);

    if (data.mode === "plan") {
      const plan = await generateFullAiTripPlan({
        origin: data.origin,
        destination: data.destination,
        days: data.days,
        travelers: data.travelers,
        budgetInr: data.budgetInr ?? null,
        style: data.style,
        interests: data.interests,
      });
      return NextResponse.json({ plan });
    }

    // Chat mode: if tripId is provided, verify membership before injecting trip context
    let context: TripContextSnapshot | undefined;
    if (data.tripId) {
      const user = await getCurrentUser();
      if (user) {
        const membership = await prisma.tripMember.findUnique({
          where: {
            tripId_userId: {
              tripId: data.tripId,
              userId: user.id,
            },
          },
          select: { status: true },
        });
        if (membership && membership.status !== "REMOVED") {
          const trip = await getHydratedTrip(data.tripId);
          if (trip) {
            context = {
              tripName: trip.name,
              origin: trip.origin,
              destination: trip.destination,
              stops: trip.stops.map((s) => s.locationName),
              totalSpendFormatted: formatMinorCurrency(
                trip.financials.totalTripCostMinor,
                trip.baseCurrency
              ),
              budgetFormatted:
                trip.budgetMinor !== null
                  ? formatMinorCurrency(trip.budgetMinor, trip.baseCurrency)
                  : null,
              memberCount: trip.members.filter((m) => m.status === "ACTIVE")
                .length,
              categoryBreakdown: trip.financials.categoryTotals.map((c) => ({
                category: c.category,
                amountFormatted: formatMinorCurrency(
                  c.totalMinor,
                  trip.baseCurrency
                ),
              })),
            };
          }
        }
      }
    }

    const result = await answerTripDoubt({
      question: data.question,
      history: data.history,
      context,
    });

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
