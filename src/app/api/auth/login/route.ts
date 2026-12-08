import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { setSessionCookie, verifyPassword } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-errors";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const limit = checkRateLimit(`login:${ip}`, {
      maxRequests: 25,
      windowMs: 60_000,
    });
    if (!limit.allowed) {
      throw new ApiError(
        429,
        `Too many login attempts. Please wait ${limit.retryAfterSeconds}s.`,
        "RATE_LIMITED"
      );
    }

    const body = await req.json();
    const data = loginSchema.parse(body);

    const user = await prisma.user.findUnique({
      where: { email: data.email },
    });

    if (!user) {
      throw new ApiError(401, "Invalid email or password.", "INVALID_CREDENTIALS");
    }

    const valid = await verifyPassword(data.password, user.passwordHash);
    if (!valid) {
      throw new ApiError(401, "Invalid email or password.", "INVALID_CREDENTIALS");
    }

    await setSessionCookie({
      userId: user.id,
      email: user.email,
      name: user.name,
    });

    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl,
        avatarColor: user.avatarColor,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
