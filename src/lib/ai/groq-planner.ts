import { lookupCitySuggestions } from "@/lib/trips/route-service";

export type TravelModeValue =
  | "CAR_CAB"
  | "BUS"
  | "TRAIN"
  | "FLIGHT"
  | "BIKE"
  | "WALKING";

export interface GeneratedTripPlan {
  tripName: string;
  origin: string;
  destination: string;
  summary: string;
  estimatedBudgetInr: number;
  stops: Array<{
    locationName: string;
    travelModeFromPrev: TravelModeValue;
    stayHours: number;
    notes: string;
    interestingPlaces: string[];
    localFood: string[];
  }>;
  dayByDay: Array<{
    day: number;
    title: string;
    activities: string[];
    estimatedGroupSpendInr: number;
  }>;
  costOptimizationTips: string[];
  source: "groq" | "deterministic-fallback";
}

export interface TripContextSnapshot {
  tripName?: string;
  origin?: string;
  destination?: string;
  stops?: string[];
  totalSpendFormatted?: string;
  budgetFormatted?: string | null;
  memberCount?: number;
  categoryBreakdown?: Array<{ category: string; amountFormatted: string }>;
}

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODELS = [
  "openai/gpt-oss-120b",
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-20b",
];

async function callGroqChat(
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
  options?: { jsonMode?: boolean; maxTokens?: number }
): Promise<string | null> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) return null;

  for (const model of GROQ_MODELS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18000);

    try {
      const res = await fetch(GROQ_API_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: options?.jsonMode ? 0.35 : 0.6,
          max_tokens: options?.maxTokens ?? 1600,
          ...(options?.jsonMode ? { response_format: { type: "json_object" } } : {}),
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        continue;
      }

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = json.choices?.[0]?.message?.content?.trim();
      if (content) return content;
    } catch {
      // try next active model
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}

export async function answerTripDoubt(params: {
  question: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  context?: TripContextSnapshot;
}): Promise<{ reply: string; source: "groq" | "deterministic-fallback" }> {
  const ctxLines: string[] = [];
  if (params.context?.tripName) {
    ctxLines.push(`Trip Name: ${params.context.tripName}`);
  }
  if (params.context?.origin && params.context?.destination) {
    ctxLines.push(
      `Route: ${params.context.origin} -> ${params.context.destination}`
    );
  }
  if (params.context?.stops && params.context.stops.length > 0) {
    ctxLines.push(`Planned Stops: ${params.context.stops.join(" -> ")}`);
  }
  if (params.context?.memberCount) {
    ctxLines.push(`Group Size: ${params.context.memberCount} travelers`);
  }
  if (params.context?.totalSpendFormatted) {
    ctxLines.push(`Current Total Spend: ${params.context.totalSpendFormatted}`);
  }
  if (params.context?.budgetFormatted) {
    ctxLines.push(`Trip Budget: ${params.context.budgetFormatted}`);
  }
  if (
    params.context?.categoryBreakdown &&
    params.context.categoryBreakdown.length > 0
  ) {
    ctxLines.push(
      `Spend by Category: ${params.context.categoryBreakdown
        .map((c) => `${c.category}: ${c.amountFormatted}`)
        .join(", ")}`
    );
  }

  const systemPrompt = `You are TripSplit AI, an expert group travel strategist, route advisor, and budget optimization assistant.
Help users with:
1. Route doubts (best stopovers, road/train/flight choices, timing, safety).
2. Interesting places to visit, hidden gems, and authentic local food along the route.
3. Practical ways to optimize group money spend (shared cabs vs trains, off-peak stays, splitting fixed bookings).

Important boundary: Never claim to modify the user's TripSplit expense ledger or calculate official settlements; keep advice practical, structured with concise bullet points, and tailored to the trip context below.

${ctxLines.length > 0 ? `CURRENT TRIP CONTEXT:\n${ctxLines.join("\n")}` : "No active trip selected; give general travel advice."}`;

  const messages: Array<{
    role: "system" | "user" | "assistant";
    content: string;
  }> = [
    { role: "system", content: systemPrompt },
    ...(params.history ?? []).slice(-6),
    { role: "user", content: params.question },
  ];

  const aiReply = await callGroqChat(messages, { maxTokens: 1100 });
  if (aiReply) {
    return { reply: aiReply, source: "groq" };
  }

  // Graceful fallback if API key is missing or rate-limited
  const stops = params.context?.stops ?? [];
  const suggestions = stops
    .map((s) => {
      const info = lookupCitySuggestions(s);
      if (!info) return null;
      return `• **${s}**: Visit ${info.places.slice(0, 3).join(", ")}. Try ${info.food.slice(0, 2).join(", ")}.`;
    })
    .filter(Boolean)
    .join("\n");

  const fallbackReply = [
    `Here are practical route & spend-optimization tips${
      params.context?.tripName ? ` for **${params.context.tripName}**` : ""
    }:`,
    suggestions ||
      "• Break long legs (>250 km) with overnight Train (3A/SL) or Volvo Bus to save 1 night of hotel cost.",
    "• **Group Spend Optimization**: Pre-book stays and inter-city trains early, use shared cabs/self-drive for 3–5 travelers on 50–200 km hops, and track fixed bookings up front in TripSplit.",
    "• **Tip**: Check the **Route & Fares** tab to compare OpenStreetMap shortest vs. fastest paths, exact petrol litres, and train class fares.",
  ].join("\n\n");

  return { reply: fallbackReply, source: "deterministic-fallback" };
}

export async function generateFullAiTripPlan(params: {
  origin: string;
  destination: string;
  days: number;
  travelers: number;
  budgetInr?: number | null;
  style: "Backpacker" | "Balanced" | "Comfort" | "Adventure";
  interests?: string;
}): Promise<GeneratedTripPlan> {
  const systemPrompt = `You are TripSplit AI, an expert multi-stop trip planner.
Return ONLY valid JSON matching this exact TypeScript structure (no markdown wrapper):
{
  "tripName": "string",
  "origin": "string",
  "destination": "string",
  "summary": "string (2 sentences)",
  "estimatedBudgetInr": number,
  "stops": [
    {
      "locationName": "string (city/town name)",
      "travelModeFromPrev": "TRAIN" | "CAR_CAB" | "BUS" | "FLIGHT" | "BIKE" | "WALKING",
      "stayHours": number,
      "notes": "string (what to do / why stop here)",
      "interestingPlaces": ["string", "string", "string"],
      "localFood": ["string", "string"]
    }
  ],
  "dayByDay": [
    {
      "day": number,
      "title": "string",
      "activities": ["string", "string"],
      "estimatedGroupSpendInr": number
    }
  ],
  "costOptimizationTips": ["string", "string", "string", "string"]
}
Rules:
- First stop MUST be the origin, last stop MUST be the destination, with 1 to 4 logical intermediate stops along the route.
- travelModeFromPrev must strictly be one of: CAR_CAB, BUS, TRAIN, FLIGHT, BIKE, WALKING.
- Optimize the itinerary and transport choices for the requested budget and group size.`;

  const userPrompt = `Plan a ${params.days}-day group trip for ${params.travelers} travelers:
- Origin: ${params.origin}
- Destination: ${params.destination}
- Travel Style: ${params.style}
- Target Total Group Budget: ${params.budgetInr ? `₹${params.budgetInr}` : "Value-optimized"}
- Interests / Preferences: ${params.interests?.trim() || "Scenic spots, local food, efficient transport, best value stays"}`;

  const raw = await callGroqChat(
    [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    { jsonMode: true, maxTokens: 1800 }
  );

  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<GeneratedTripPlan>;
      if (
        parsed.tripName &&
        Array.isArray(parsed.stops) &&
        parsed.stops.length >= 2
      ) {
        const allowedModes = new Set<TravelModeValue>([
          "CAR_CAB",
          "BUS",
          "TRAIN",
          "FLIGHT",
          "BIKE",
          "WALKING",
        ]);
        return {
          tripName: parsed.tripName,
          origin: parsed.origin || params.origin,
          destination: parsed.destination || params.destination,
          summary:
            parsed.summary ||
            `${params.days}-day optimized route from ${params.origin} to ${params.destination}.`,
          estimatedBudgetInr:
            typeof parsed.estimatedBudgetInr === "number"
              ? Math.round(parsed.estimatedBudgetInr)
              : params.budgetInr ?? params.days * params.travelers * 1800,
          stops: parsed.stops.map((s) => ({
            locationName: String(s.locationName || params.origin),
            travelModeFromPrev: allowedModes.has(
              s.travelModeFromPrev as TravelModeValue
            )
              ? (s.travelModeFromPrev as TravelModeValue)
              : "CAR_CAB",
            stayHours: Number(s.stayHours) || 12,
            notes: String(s.notes || ""),
            interestingPlaces: Array.isArray(s.interestingPlaces)
              ? s.interestingPlaces.slice(0, 4).map(String)
              : [],
            localFood: Array.isArray(s.localFood)
              ? s.localFood.slice(0, 3).map(String)
              : [],
          })),
          dayByDay: Array.isArray(parsed.dayByDay)
            ? parsed.dayByDay.map((d, idx) => ({
                day: Number(d.day) || idx + 1,
                title: String(d.title || `Day ${idx + 1}`),
                activities: Array.isArray(d.activities)
                  ? d.activities.map(String)
                  : [],
                estimatedGroupSpendInr: Number(d.estimatedGroupSpendInr) || 0,
              }))
            : [],
          costOptimizationTips: Array.isArray(parsed.costOptimizationTips)
            ? parsed.costOptimizationTips.map(String)
            : [],
          source: "groq",
        };
      }
    } catch {
      // Fall through to deterministic fallback if JSON parse fails
    }
  }

  // Deterministic fallback itinerary
  const originMeta = lookupCitySuggestions(params.origin);
  const destMeta = lookupCitySuggestions(params.destination);
  const perDayBudget = Math.round(
    (params.budgetInr ?? params.days * params.travelers * 1800) / params.days
  );

  return {
    tripName: `${params.origin} to ${params.destination} (${params.days}D)`,
    origin: params.origin,
    destination: params.destination,
    summary: `Smart ${params.days}-day ${params.style.toLowerCase()} plan for ${params.travelers} travelers from ${params.origin} to ${params.destination}.`,
    estimatedBudgetInr: params.budgetInr ?? perDayBudget * params.days,
    stops: [
      {
        locationName: params.origin,
        travelModeFromPrev: "TRAIN",
        stayHours: 4,
        notes: "Departure point — board morning express/train or start early.",
        interestingPlaces: originMeta?.places.slice(0, 3) ?? ["City Center"],
        localFood: originMeta?.food.slice(0, 2) ?? ["Local Breakfast"],
      },
      {
        locationName: params.destination,
        travelModeFromPrev: "TRAIN",
        stayHours: Math.max(12, (params.days - 1) * 24),
        notes: "Primary destination stay, sightseeing & local food exploration.",
        interestingPlaces: destMeta?.places.slice(0, 3) ?? [
          "Main Attractions",
          "Old Market",
        ],
        localFood: destMeta?.food.slice(0, 2) ?? ["Regional Thali"],
      },
    ],
    dayByDay: Array.from({ length: params.days }, (_, i) => ({
      day: i + 1,
      title:
        i === 0
          ? `Travel from ${params.origin} & Check-in`
          : i === params.days - 1
            ? `Final Sightseeing & Return`
            : `Explore ${params.destination}`,
      activities: [
        "Morning landmark visit before peak crowds",
        "Local lunch & evening market walk",
      ],
      estimatedGroupSpendInr: perDayBudget,
    })),
    costOptimizationTips: [
      `Split shared cabs or self-drive petrol across all ${params.travelers} travelers instead of booking solo rides.`,
      "Book overnight trains (3A/SL) on long legs to save a hotel night.",
      "Pre-book group accommodation 1–2 weeks early and record it as a fixed cost in TripSplit.",
      "Eat at verified local dhabas/markets near major attractions instead of tourist-trap restaurants.",
    ],
    source: "deterministic-fallback",
  };
}
