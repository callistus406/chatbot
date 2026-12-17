import { Schema, model, models, type Model } from "mongoose";
import type { Citation, MessageImage, Role } from "@/types/chat";

export interface MessageDoc {
  role: Role;
  content: string;
  model?: string;
  citations?: Citation[];
  images?: MessageImage[];
  createdAt: Date;
}

export interface ConversationDoc {
  title: string;
  model: string;
  messages: MessageDoc[];
  createdAt: Date;
  updatedAt: Date;
}

const CitationSchema = new Schema<Citation>(
  {
    url: { type: String, required: true },
    title: { type: String, default: "" },
    startIndex: { type: Number, required: true },
    endIndex: { type: Number, required: true },
  },
  { _id: false },
);

const MessageImageSchema = new Schema<MessageImage>(
  {
    id: { type: String, required: true },
    prompt: { type: String, default: "" },
  },
  { _id: false, id: false },
);

const MessageSchema = new Schema<MessageDoc>(
  {
    role: { type: String, enum: ["user", "assistant"], required: true },
    // Empty for a reply that is only an image.
    content: { type: String, default: "" },
    model: { type: String },
    // No default, so replies without sources don't carry an empty array.
    citations: { type: [CitationSchema], default: undefined },
    images: { type: [MessageImageSchema], default: undefined },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const ConversationSchema = new Schema<ConversationDoc>(
  {
    title: { type: String, required: true, trim: true },
    model: { type: String, required: true },
    messages: { type: [MessageSchema], default: [] },
  },
  { timestamps: true },
);

ConversationSchema.index({ updatedAt: -1 });

// Reuse the compiled model across hot reloads.
export const Conversation: Model<ConversationDoc> =
  (models.Conversation as Model<ConversationDoc> | undefined) ??
  model<ConversationDoc>("Conversation", ConversationSchema);
