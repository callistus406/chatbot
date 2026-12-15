import type { NextRequest } from "next/server";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import { connectToDatabase } from "@/lib/mongodb";
import { isObjectId, jsonError, readJsonObject } from "@/lib/api";
import { isModelId } from "@/lib/models";
import { getOpenAI } from "@/lib/openai";
import { Conversation, type MessageDoc } from "@/models/Conversation";

export const maxDuration = 60;

const MAX_MESSAGE_LENGTH = 32_000;
const TITLE_LENGTH = 40;

function makeTitle(message: string): string {
  const oneLine = message.replace(/\s+/g, " ").trim();
  return oneLine.length > TITLE_LENGTH ? `${oneLine.slice(0, TITLE_LENGTH).trimEnd()}…` : oneLine;
}

export async function POST(req: NextRequest) {
  const body = await readJsonObject(req);
  if (!body) return jsonError("Request body must be a JSON object.", 400);

  const { conversationId, message, model } = body;
  if (typeof message !== "string" || !message.trim() || message.length > MAX_MESSAGE_LENGTH) {
    return jsonError(`Message must be 1-${MAX_MESSAGE_LENGTH} characters.`, 400);
  }
  if (!isModelId(model)) return jsonError("Unsupported model.", 400);
  if (conversationId !== undefined && !isObjectId(conversationId)) {
    return jsonError("Invalid conversation id.", 400);
  }

  let id: string;
  let history: Pick<MessageDoc, "role" | "content">[];
  try {
    await connectToDatabase();

    if (conversationId === undefined) {
      const created = await Conversation.create({
        title: makeTitle(message),
        model,
        messages: [{ role: "user", content: message }],
      });
      id = created.id;
      history = [{ role: "user", content: message }];
    } else {
      const existing = await Conversation.findById(conversationId).select("messages").lean();
      if (!existing) return jsonError("Conversation not found.", 404);

      id = conversationId;
      history = existing.messages.map(({ role, content }) => ({ role, content }));

      // A retry resends the user message whose reply failed; don't store it twice.
      const last = history.at(-1);
      const isRetry = last?.role === "user" && last.content === message;
      if (isRetry) {
        await Conversation.updateOne({ _id: id }, { $set: { model } });
      } else {
        history.push({ role: "user", content: message });
        await Conversation.updateOne(
          { _id: id },
          { $set: { model }, $push: { messages: { role: "user", content: message } } },
        );
      }
    }
  } catch (err) {
    console.error("POST /api/chat persistence failed", err);
    return jsonError("Failed to save the conversation.", 500);
  }

  let completion;
  try {
    completion = await getOpenAI().chat.completions.create(
      { model, messages: history as ChatCompletionMessageParam[], stream: true },
      { signal: req.signal },
    );
  } catch (err) {
    console.error("OpenAI request failed", err);
    // The user message is already saved; expose the id so the client can retry into the same conversation.
    return jsonError("The model request failed. Please try again.", 502, { "X-Conversation-Id": id });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let content = "";
      let failure: unknown;
      try {
        for await (const chunk of completion) {
          const delta = chunk.choices[0]?.delta?.content;
          if (!delta) continue;
          content += delta;
          controller.enqueue(encoder.encode(delta));
        }
      } catch (err) {
        failure = err;
      }

      // Runs for completion, user abort and mid-stream failure alike, so partial replies survive.
      if (content) {
        try {
          await Conversation.updateOne(
            { _id: id },
            { $push: { messages: { role: "assistant", content, model } } },
          );
        } catch (err) {
          console.error("Failed to save assistant message", err);
        }
      }

      if (req.signal.aborted) return;
      if (failure) {
        console.error("OpenAI stream failed", failure);
        controller.error(failure);
      } else {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Conversation-Id": id,
    },
  });
}
