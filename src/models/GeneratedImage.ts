import { Schema, model, models, type Model, type Types } from "mongoose";

// Kept outside the conversation document: MongoDB caps documents at 16 MB,
// and loading a chat shouldn't download every picture in it.
export interface GeneratedImageDoc {
  conversationId: Types.ObjectId;
  data: Buffer;
  contentType: string;
  prompt: string;
  createdAt: Date;
}

const GeneratedImageSchema = new Schema<GeneratedImageDoc>(
  {
    conversationId: { type: Schema.Types.ObjectId, required: true, index: true },
    data: { type: Buffer, required: true },
    contentType: { type: String, required: true },
    prompt: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export const GeneratedImage: Model<GeneratedImageDoc> =
  (models.GeneratedImage as Model<GeneratedImageDoc> | undefined) ??
  model<GeneratedImageDoc>("GeneratedImage", GeneratedImageSchema);
