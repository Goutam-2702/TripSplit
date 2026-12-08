import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { setSessionCookie } from "@/lib/auth";
import { handleApiError } from "@/lib/api-errors";
import { ensureRajasthanDemoTrip } from "@/lib/demo/rajasthan-seed";

const demoSchema = z.object({
  action: z.enum(["launch", "reset"]).default("launch"),
  persona: z.enum(["aman", "riya", "karan", "neha"]).default("aman"),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const data = demoSchema.parse(body);

    const { trip, usersByKey } = await ensureRajasthanDemoTrip({
      reset: data.action === "reset",
    });

    const user = usersByKey[data.persona] ?? usersByKey.aman;
    await setSessionCookie({
      userId: user.id,
      email: user.email,
      name: user.name,
    });

    return NextResponse.json({
      tripId: trip.id,
      inviteCode: trip.inviteCode,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        avatarColor: user.avatarColor,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
