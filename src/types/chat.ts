export type Role = "user" | "assistant";

export interface Message {
  role: Role;
  content: string;
  /** Model that generated an assistant message. */
  model?: string;
  createdAt?: string;
}

export interface ConversationSummary {
  _id: string;
  title: string;
  model: string;
  updatedAt: string;
}

export interface Conversation extends ConversationSummary {
  messages: Message[];
  createdAt: string;
}

/** Body of POST /api/chat. The server owns history, so only the new message is sent. */
export interface ChatRequest {
  conversationId?: string;
  message: string;
  model: string;
}
