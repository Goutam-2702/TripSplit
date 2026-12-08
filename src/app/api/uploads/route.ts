import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-errors";

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const MAX_BYTES = 1_500_000; // 1.5 MB limit for inline safe persistence

export async function POST(req: NextRequest) {
  try {
    await requireUser();
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      throw new ApiError(400, "No receipt image file provided.");
    }

    if (!ALLOWED_TYPES.has(file.type)) {
      throw new ApiError(
        400,
        "Unsupported file type. Please upload PNG, JPG, WEBP, or GIF."
      );
    }

    if (file.size > MAX_BYTES) {
      throw new ApiError(
        400,
        "Receipt image must be smaller than 1.5 MB."
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const dataUrl = `data:${file.type};base64,${buffer.toString("base64")}`;

    return NextResponse.json({
      url: dataUrl,
      name: file.name,
      size: file.size,
      type: file.type,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
