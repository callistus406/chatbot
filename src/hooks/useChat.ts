"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { readChatEvents } from "@/lib/chatStream";
import type { ChatTool, Conversation, Message } from "@/types/chat";

export type ChatStatus = "idle" | "waiting" | "searching" | "generating" | "streaming" | "error";

interface UseChatOptions {
  onConversationCreated?: (id: string) => void;
  /** Called after every send settles (done, stopped or failed) so callers can refresh history. */
  onSettled?: () => void;
}

async function readError(res: Response): Promise<string> {
  const body: unknown = await res.json().catch(() => null);
  if (body && typeof body === "object" && "error" in body && typeof body.error === "string") {
    return body.error;
  }
  return `Request failed (${res.status}).`;
}

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === "AbortError";
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Something went wrong.";
}

export function useChat(options: UseChatOptions = {}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [status, setStatus] = useState<ChatStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const runRef = useRef(0);
  const loadRef = useRef(0);
  const idRef = useRef<string | null>(null);
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  const setId = useCallback((id: string | null) => {
    idRef.current = id;
    setConversationId(id);
  }, []);

  const run = useCallback(async (text: string, model: string, tool: ChatTool, appendUser: boolean) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const runId = ++runRef.current;
    const isCurrent = () => runRef.current === runId;

    setError(null);
    setStatus("waiting");
    setMessages((prev) => [
      ...prev,
      ...(appendUser ? [{ role: "user" as const, content: text }] : []),
      { role: "assistant", content: "", model },
    ]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: idRef.current ?? undefined,
          message: text,
          model,
          webSearch: tool === "search",
          imageGeneration: tool === "image",
        }),
        signal: controller.signal,
      });
      // Read the id before the status check: a failed first message still created the conversation.
      const newId = res.headers.get("X-Conversation-Id");
      if (newId && newId !== idRef.current && isCurrent()) {
        setId(newId);
        optionsRef.current.onConversationCreated?.(newId);
      }
      if (!res.ok || !res.body) throw new Error(await readError(res));

      const patchReply = (patch: (reply: Message) => Partial<Message>) =>
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          return [...prev.slice(0, -1), { ...last, ...patch(last) }];
        });

      for await (const event of readChatEvents(res.body)) {
        if (!isCurrent()) continue;
        if (event.type === "error") throw new Error(event.message);
        if (event.type === "searching") {
          setStatus("searching");
        } else if (event.type === "generating_image") {
          setStatus("generating");
        } else if (event.type === "image") {
          setStatus("streaming");
          patchReply((reply) => ({ images: [...(reply.images ?? []), event.image] }));
        } else if (event.type === "delta") {
          setStatus("streaming");
          patchReply((reply) => ({ content: reply.content + event.text }));
        } else if (event.type === "citations") {
          patchReply(() => ({ citations: event.citations }));
        }
      }
      if (isCurrent()) setStatus("idle");
    } catch (err) {
      if (!isCurrent()) return;
      if (isAbortError(err)) {
        setStatus("idle");
      } else {
        setError(errorMessage(err));
        setStatus("error");
      }
    } finally {
      if (isCurrent()) {
        abortRef.current = null;
        // Drop the placeholder when nothing streamed (stopped early or failed before the first token).
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          const empty = last?.role === "assistant" && !last.content && !last.images?.length;
          return empty ? prev.slice(0, -1) : prev;
        });
        optionsRef.current.onSettled?.();
      }
    }
  }, [setId]);

  const send = useCallback(
    (text: string, model: string, tool: ChatTool) => {
      const trimmed = text.trim();
      if (!trimmed || abortRef.current) return;
      return run(trimmed, model, tool, true);
    },
    [run],
  );

  /** Resends the last user message. The server skips re-saving it if the reply never arrived. */
  const retry = useCallback(
    (model: string, tool: ChatTool) => {
      if (abortRef.current) return;
      const last = messages[messages.length - 1];
      if (last?.role === "user") return run(last.content, model, tool, false);
      const lastUser = messages.findLast((m) => m.role === "user");
      if (lastUser) return run(lastUser.content, model, tool, true);
    },
    [messages, run],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    runRef.current++;
    loadRef.current++;
    setMessages([]);
    setId(null);
    setStatus("idle");
    setError(null);
    setIsLoading(false);
  }, [setId]);

  const load = useCallback(
    async (id: string): Promise<Conversation | null> => {
      reset();
      const loadId = loadRef.current;
      setIsLoading(true);
      try {
        const res = await fetch(`/api/conversations/${id}`);
        if (!res.ok) throw new Error(await readError(res));
        const conversation: Conversation = await res.json();
        if (loadRef.current !== loadId) return null;
        setMessages(conversation.messages);
        setId(conversation._id);
        return conversation;
      } catch (err) {
        if (loadRef.current === loadId) {
          setError(errorMessage(err));
          setStatus("error");
        }
        return null;
      } finally {
        if (loadRef.current === loadId) setIsLoading(false);
      }
    },
    [reset, setId],
  );

  return { messages, conversationId, status, error, isLoading, send, retry, stop, reset, load };
}
