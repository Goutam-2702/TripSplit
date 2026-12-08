import { cookies } from "next/headers";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/api-errors";
import type { MemberRole, MembershipStatus } from "@prisma/client";

const SESSION_COOKIE_NAME = "tripsplit_session";
const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 14; // 14 days

const globalForAuth = globalThis as unknown as {
  devJwtSecret?: string;
};

function getJwtSecret(): Uint8Array {
  const configured = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (configured && configured.length >= 16) {
    return new TextEncoder().encode(configured);
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "AUTH_SECRET environment variable must be configured in production (min 16 characters)."
    );
  }
  if (!globalForAuth.devJwtSecret) {
    globalForAuth.devJwtSecret = crypto.randomBytes(32).toString("hex");
  }
  return new TextEncoder().encode(globalForAuth.devJwtSecret);
}

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
}

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  avatarColor: string;
  createdAt: Date;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({
    email: payload.email,
    name: payload.name,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DURATION_SECONDS}s`)
    .sign(getJwtSecret());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (!payload.sub || typeof payload.email !== "string") {
      return null;
    }
    return {
      userId: payload.sub,
      email: payload.email,
      name: typeof payload.name === "string" ? payload.name : "",
    };
  } catch {
    return null;
  }
}

export async function setSessionCookie(payload: SessionPayload): Promise<void> {
  const token = await createSessionToken(payload);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getCurrentUser(): Promise<SafeUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;

    const session = await verifySessionToken(token);
    if (!session) return null;

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        name: true,
        email: true,
        avatarUrl: true,
        avatarColor: true,
        createdAt: true,
      },
    });
    return user;
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<SafeUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new ApiError(401, "Authentication required. Please sign in.", "UNAUTHORIZED");
  }
  return user;
}

export interface TripAccessContext {
  user: SafeUser;
  member: {
    id: string;
    tripId: string;
    userId: string;
    role: MemberRole;
    status: MembershipStatus;
    joinedAt: Date;
    leftAt: Date | null;
  };
  trip: {
    id: string;
    status: "ACTIVE" | "CLOSED";
    version: number;
    baseCurrency: string;
    createdById: string;
  };
}

/**
 * Ensures the authenticated user belongs to the trip (and wasn't removed).
 * Optionally requires ADMIN role or an ACTIVE trip status.
 */
export async function requireTripAccess(
  tripId: string,
  options?: {
    requireAdmin?: boolean;
    requireActiveMember?: boolean;
    requireActiveTrip?: boolean;
  }
): Promise<TripAccessContext> {
  const user = await requireUser();

  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    select: {
      id: true,
      status: true,
      version: true,
      baseCurrency: true,
      createdById: true,
    },
  });

  if (!trip) {
    throw new ApiError(404, "Trip not found.", "TRIP_NOT_FOUND");
  }

  const member = await prisma.tripMember.findUnique({
    where: {
      tripId_userId: {
        tripId,
        userId: user.id,
      },
    },
    select: {
      id: true,
      tripId: true,
      userId: true,
      role: true,
      status: true,
      joinedAt: true,
      leftAt: true,
    },
  });

  if (!member || member.status === "REMOVED") {
    throw new ApiError(
      403,
      "You do not have access to this trip.",
      "FORBIDDEN"
    );
  }

  if (options?.requireActiveMember && member.status !== "ACTIVE") {
    throw new ApiError(
      403,
      "Inactive or departed members cannot perform this action.",
      "MEMBER_INACTIVE"
    );
  }

  if (options?.requireAdmin && member.role !== "ADMIN") {
    throw new ApiError(
      403,
      "Only a Trip Admin can perform this action.",
      "ADMIN_REQUIRED"
    );
  }

  if (options?.requireActiveTrip && trip.status === "CLOSED") {
    throw new ApiError(
      400,
      "This trip is closed and locked for modifications.",
      "TRIP_CLOSED"
    );
  }

  return { user, member, trip };
}
