import type { Tool } from "openai/resources/responses/responses";

export const IMAGE_CONTENT_TYPE = "image/jpeg";

export const imageGenerationTool: Tool = {
  type: "image_generation",
  model: "gpt-image-2.6-flare",
  size: "1024x1024",
  quality: "medium",
  output_format: "jpeg",
};

const REFUSAL_CODES = ["moderation_blocked", "image_content_policy_violation"];

export class ImageError extends Error {
  constructor(
    message: string,
    readonly code?: string | null,
  ) {
    super(message);
  }
}

/** Turns an OpenAI failure into a message that is safe to show the user. */
export function userMessageFor(err: unknown, fallback: string): string {
  const code = err && typeof err === "object" && "code" in err ? err.code : null;
  return typeof code === "string" && REFUSAL_CODES.includes(code)
    ? "The image request was refused by OpenAI's content policy. Try a different description."
    : fallback;
}
