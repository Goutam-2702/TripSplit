import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, requireUser, setSessionCookie } from "@/lib/auth";
import { handleApiError } from "@/lib/api-errors";
import { isSafeHttpUrl } from "@/lib/validation";

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  avatarUrl: z
    .string()
    .trim()
    .refine((v) => isSafeHttpUrl(v), "Avatar URL must use http or https")
    .nullable()
    .optional(),
  avatarColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    return NextResponse.json({ user });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const current = await requireUser();
    const body = await req.json();
    const data = updateProfileSchema.parse(body);

    const updated = await prisma.user.update({
      where: { id: current.id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.avatarUrl !== undefined ? { avatarUrl: data.avatarUrl } : {}),
        ...(data.avatarColor !== undefined ? { avatarColor: data.avatarColor } : {}),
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
      userId: updated.id,
      email: updated.email,
      name: updated.name,
    });

    return NextResponse.json({ user: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
