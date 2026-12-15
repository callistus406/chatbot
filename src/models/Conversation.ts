import { Schema, model, models, type Model } from "mongoose";
import type { Role } from "@/types/chat";

export interface MessageDoc {
  role: Role;
  content: string;
  model?: string;
  createdAt: Date;
}

export interface ConversationDoc {
  title: string;
  model: string;
  messages: MessageDoc[];
  createdAt: Date;
  updatedAt: Date;
}

const MessageSchema = new Schema<MessageDoc>(
  {
    role: { type: String, enum: ["user", "assistant"], required: true },
    content: { type: String, required: true },
    model: { type: String },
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
