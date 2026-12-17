import type { NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { isObjectId, jsonError, readJsonObject } from "@/lib/api";
import { isModelId } from "@/lib/models";
import { Conversation } from "@/models/Conversation";
import { GeneratedImage } from "@/models/GeneratedImage";

const MAX_TITLE_LENGTH = 100;

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/conversations/[id]">) {
  const { id } = await ctx.params;
  if (!isObjectId(id)) return jsonError("Invalid conversation id.", 400);

  try {
    await connectToDatabase();
    const conversation = await Conversation.findById(id).lean();
    if (!conversation) return jsonError("Conversation not found.", 404);
    return Response.json(conversation);
  } catch (err) {
    console.error("GET /api/conversations/[id] failed", err);
    return jsonError("Failed to load conversation.", 500);
  }
}

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/conversations/[id]">) {
  const { id } = await ctx.params;
  if (!isObjectId(id)) return jsonError("Invalid conversation id.", 400);

  const body = await readJsonObject(req);
  if (!body) return jsonError("Request body must be a JSON object.", 400);

  const update: { title?: string; model?: string } = {};
  if (body.title !== undefined) {
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title || title.length > MAX_TITLE_LENGTH) {
      return jsonError(`Title must be 1-${MAX_TITLE_LENGTH} characters.`, 400);
    }
    update.title = title;
  }
  if (body.model !== undefined) {
    if (!isModelId(body.model)) return jsonError("Unsupported model.", 400);
    update.model = body.model;
  }
  if (Object.keys(update).length === 0) return jsonError("Nothing to update.", 400);

  try {
    await connectToDatabase();
    const conversation = await Conversation.findByIdAndUpdate(id, update, { new: true })
      .select("_id title model updatedAt")
      .lean();
    if (!conversation) return jsonError("Conversation not found.", 404);
    return Response.json(conversation);
  } catch (err) {
    console.error("PATCH /api/conversations/[id] failed", err);
    return jsonError("Failed to update conversation.", 500);
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/conversations/[id]">) {
  const { id } = await ctx.params;
  if (!isObjectId(id)) return jsonError("Invalid conversation id.", 400);

  try {
    await connectToDatabase();
    const deleted = await Conversation.findByIdAndDelete(id).select("_id").lean();
    if (!deleted) return jsonError("Conversation not found.", 404);
    await GeneratedImage.deleteMany({ conversationId: id });
    return new Response(null, { status: 204 });
  } catch (err) {
    console.error("DELETE /api/conversations/[id] failed", err);
    return jsonError("Failed to delete conversation.", 500);
  }
}
