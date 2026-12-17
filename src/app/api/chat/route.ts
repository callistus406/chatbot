import type { NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { encodeChatEvent } from "@/lib/chatStream";
import { isObjectId, jsonError, readJsonObject } from "@/lib/api";
import { IMAGE_CONTENT_TYPE, ImageError, imageGenerationTool, userMessageFor } from "@/lib/imageTool";
import { isModelId } from "@/lib/models";
import { getOpenAI } from "@/lib/openai";
import { Conversation, type MessageDoc } from "@/models/Conversation";
import { GeneratedImage } from "@/models/GeneratedImage";
import type { ChatStreamEvent, Citation, MessageImage } from "@/types/chat";

// Image generation can take up to two minutes.
export const maxDuration = 180;

const MAX_MESSAGE_LENGTH = 32_000;
const TITLE_LENGTH = 40;
// Each search call is billed, so cap how many one reply can make.
const MAX_SEARCH_CALLS = 3;

function makeTitle(message: string): string {
  const oneLine = message.replace(/\s+/g, " ").trim();
  return oneLine.length > TITLE_LENGTH ? `${oneLine.slice(0, TITLE_LENGTH).trimEnd()}…` : oneLine;
}

/** What the model sees for a stored message: a short note stands in for each picture. */
function toModelInput({ role, content, images }: Pick<MessageDoc, "role" | "content" | "images">) {
  const notes = (images ?? []).map((image) => `[Generated image: ${image.prompt}]`);
  return { role, content: [content, ...notes].filter(Boolean).join("\n") };
}

function isWebUrl(url: string): boolean {
  return URL.canParse(url) && /^https?:$/.test(new URL(url).protocol);
}

export async function POST(req: NextRequest) {
  const body = await readJsonObject(req);
  if (!body) return jsonError("Request body must be a JSON object.", 400);

  const { conversationId, message, model, webSearch = false, imageGeneration = false } = body;
  if (typeof message !== "string" || !message.trim() || message.length > MAX_MESSAGE_LENGTH) {
    return jsonError(`Message must be 1-${MAX_MESSAGE_LENGTH} characters.`, 400);
  }
  if (!isModelId(model)) return jsonError("Unsupported model.", 400);
  if (typeof webSearch !== "boolean") return jsonError("webSearch must be true or false.", 400);
  if (typeof imageGeneration !== "boolean") return jsonError("imageGeneration must be true or false.", 400);
  if (webSearch && imageGeneration) return jsonError("Use either web search or image generation, not both.", 400);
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
      history = existing.messages.map(toModelInput);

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

  let events;
  try {
    events = await getOpenAI().responses.create(
      // MongoDB holds the history, so OpenAI is told not to retain responses.
      {
        model,
        input: history,
        stream: true,
        store: false,
        ...(webSearch && {
          // An empty approximate location stops results defaulting to the United States.
          tools: [{ type: "web_search" as const, user_location: { type: "approximate" as const } }],
          max_tool_calls: MAX_SEARCH_CALLS,
        }),
        // One image per reply: each one is billed.
        ...(imageGeneration && { tools: [imageGenerationTool], max_tool_calls: 1 }),
      },
      // An image in progress is likely billed anyway, so let it finish and be saved after a Stop.
      { signal: imageGeneration ? undefined : req.signal },
    );
  } catch (err) {
    console.error("OpenAI request failed", err);
    // The user message is already saved; expose the id so the client can retry into the same conversation.
    const reason = userMessageFor(err, "The model request failed. Please try again.");
    return jsonError(reason, 502, { "X-Conversation-Id": id });
  }

  const encoder = new TextEncoder();
  // The reply goes right after its question, even if it is saved after a later message.
  const replyPosition = history.length;
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let content = "";
      // Citation indexes are relative to their content part; this is where the current part starts.
      let partStart = 0;
      const citations: Citation[] = [];
      const images: MessageImage[] = [];
      let failure: unknown;
      let completed = false;
      const send = (event: ChatStreamEvent) => {
        if (cancelled || req.signal.aborted) return;
        controller.enqueue(encoder.encode(encodeChatEvent(event)));
      };
      try {
        for await (const event of events) {
          switch (event.type) {
            case "response.completed":
              completed = true;
              break;
            case "response.incomplete":
              throw new Error(`Response incomplete: ${event.response.incomplete_details?.reason ?? "unknown"}`);
            // Failures arrive as events, not exceptions, so surface them explicitly.
            case "error":
              throw new ImageError(event.message, event.code);
            case "response.failed":
              throw new ImageError(event.response.error?.message ?? "Response failed", event.response.error?.code);
            case "response.web_search_call.searching":
              send({ type: "searching" });
              break;
            case "response.image_generation_call.in_progress":
              send({ type: "generating_image" });
              break;
            case "response.output_item.done": {
              const { item } = event;
              if (item.type !== "image_generation_call") break;
              if (item.status === "failed" || !item.result) {
                throw new ImageError(item.error?.message ?? "Image generation failed", item.error?.code);
              }
              const prompt = item.revised_prompt ?? message;
              const stored = await GeneratedImage.create({
                conversationId: id,
                data: Buffer.from(item.result, "base64"),
                contentType: IMAGE_CONTENT_TYPE,
                prompt,
              });
              const image = { id: stored.id as string, prompt };
              images.push(image);
              send({ type: "image", image });
              break;
            }
            case "response.content_part.added":
              partStart = content.length;
              break;
            case "response.output_text.delta":
            case "response.refusal.delta":
              content += event.delta;
              send({ type: "delta", text: event.delta });
              break;
            case "response.output_text.annotation.added": {
              const { annotation } = event;
              // Only web links: the URL is rendered as a clickable href.
              if (annotation?.type !== "url_citation" || !isWebUrl(annotation.url)) break;
              citations.push({
                url: annotation.url,
                title: annotation.title,
                startIndex: partStart + annotation.start_index,
                endIndex: partStart + annotation.end_index,
              });
              break;
            }
          }
        }
        // A stream that just stops is a truncated reply, not a finished one.
        if (!completed) throw new Error("Stream ended before the response completed");
      } catch (err) {
        failure = err;
      }

      // Runs for completion, user abort and mid-stream failure alike, so partial replies survive.
      if (content || images.length) {
        try {
          const reply = {
            role: "assistant",
            content,
            model,
            ...(citations.length && { citations }),
            ...(images.length && { images }),
          };
          const { matchedCount } = await Conversation.updateOne(
            { _id: id },
            { $push: { messages: { $each: [reply], $position: replyPosition } } },
          );
          // The chat was deleted while the reply was being made.
          if (!matchedCount) await GeneratedImage.deleteMany({ conversationId: id });
        } catch (err) {
          console.error("Failed to save assistant message", err);
        }
      }

      if (cancelled || req.signal.aborted) return;
      if (failure) {
        console.error("OpenAI stream failed", failure);
        send({ type: "error", message: userMessageFor(failure, "The response was interrupted.") });
      } else if (citations.length) {
        send({ type: "citations", citations });
      }
      controller.close();
    },
    cancel() {
      cancelled = true;
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Conversation-Id": id,
    },
  });
}
