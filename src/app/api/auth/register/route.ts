import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, setSessionCookie } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-errors";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const AVATAR_COLORS = [
  "#2563EB",
  "#EA580C",
  "#0D9488",
  "#7C3AED",
  "#DB2777",
  "#059669",
  "#D97706",
];

const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().email("Please enter a valid email address").toLowerCase(),
  password: z.string().min(6, "Password must be at least 6 characters").max(100),
});

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const limit = checkRateLimit(`register:${ip}`, {
      maxRequests: 15,
      windowMs: 60_000,
    });
    if (!limit.allowed) {
      throw new ApiError(
        429,
        `Too many sign-up attempts. Please wait ${limit.retryAfterSeconds}s.`,
        "RATE_LIMITED"
      );
    }

    const body = await req.json();
    const data = registerSchema.parse(body);

    const existing = await prisma.user.findUnique({
      where: { email: data.email },
      select: { id: true },
    });

    if (existing) {
      throw new ApiError(
        409,
        "An account with this email already exists.",
        "EMAIL_EXISTS"
      );
    }

    const passwordHash = await hashPassword(data.password);
    const avatarColor =
      AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        passwordHash,
        avatarColor,
      },
      select: {
        id: true,
        name: true,
        email: true,
        avatarUrl: true,
        avatarColor: true,
        createdAt: true,
      },
    });

    await setSessionCookie({
      userId: user.id,
      email: user.email,
      name: user.name,
    });

    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
