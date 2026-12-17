import type { NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { isObjectId, jsonError } from "@/lib/api";
import { GeneratedImage } from "@/models/GeneratedImage";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/images/[id]">) {
  const { id } = await ctx.params;
  if (!isObjectId(id)) return jsonError("Invalid image id.", 400);

  try {
    await connectToDatabase();
    // Not lean(): a lean query returns BSON Binary instead of a Buffer.
    const image = await GeneratedImage.findById(id);
    if (!image) return jsonError("Image not found.", 404);
    return new Response(new Uint8Array(image.data), {
      headers: {
        "Content-Type": image.contentType,
        // An image never changes once stored.
        "Cache-Control": "private, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("GET /api/images/[id] failed", err);
    return jsonError("Failed to load image.", 500);
  }
}
