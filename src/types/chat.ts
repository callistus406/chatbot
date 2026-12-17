export type Role = "user" | "assistant";

/** A web page the reply cites. Indexes are the character range of the citation within the reply. */
export interface Citation {
  url: string;
  title: string;
  startIndex: number;
  endIndex: number;
}

/** A generated picture; the bytes are served by GET /api/images/[id]. */
export interface MessageImage {
  id: string;
  prompt: string;
}

/** The optional tool a message is sent with. */
export type ChatTool = "search" | "image" | null;

/** One line of the newline-delimited JSON stream returned by POST /api/chat. */
export type ChatStreamEvent =
  | { type: "searching" }
  | { type: "generating_image" }
  | { type: "image"; image: MessageImage }
  | { type: "delta"; text: string }
  | { type: "citations"; citations: Citation[] }
  | { type: "error"; message: string };

export interface Message {
  role: Role;
  content: string;
  /** Model that generated an assistant message. */
  model?: string;
  citations?: Citation[];
  images?: MessageImage[];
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
  webSearch?: boolean;
  imageGeneration?: boolean;
}
