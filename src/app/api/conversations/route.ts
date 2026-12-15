import { connectToDatabase } from "@/lib/mongodb";
import { jsonError } from "@/lib/api";
import { Conversation } from "@/models/Conversation";

export async function GET() {
  try {
    await connectToDatabase();
    const conversations = await Conversation.find({}, "_id title model updatedAt")
      .sort({ updatedAt: -1 })
      .lean();
    return Response.json(conversations);
  } catch (err) {
    console.error("GET /api/conversations failed", err);
    return jsonError("Failed to load conversations.", 500);
  }
}
