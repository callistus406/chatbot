"use client";

import { useEffect, useRef } from "react";
import type { ChatStatus } from "@/hooks/useChat";
import type { Message } from "@/types/chat";
import { MessageBubble } from "./MessageBubble";

const STARTER_PROMPTS = [
  { title: "Explain a concept", prompt: "Explain how HTTP caching works, with a simple example." },
  { title: "Write code", prompt: "Write a TypeScript function that debounces another function." },
  { title: "Brainstorm", prompt: "Give me 5 ideas for a weekend side project using AI." },
  { title: "Summarize", prompt: "Summarize the key differences between SQL and NoSQL databases." },
];

// Distance from the bottom within which the view counts as "following" the stream.
const PIN_THRESHOLD_PX = 80;

interface ChatThreadProps {
  messages: Message[];
  status: ChatStatus;
  error: string | null;
  isLoading: boolean;
  onSend: (text: string) => void;
  onRetry: () => void;
}

/** The progress line for the reply being made: a label, "" for just the dot, or nothing. */
function activityFor(status: ChatStatus, message: Message): string | undefined {
  if (status === "searching") return "Searching the web…";
  if (status === "generating") return "Creating an image…";
  return status === "waiting" && !message.content ? "" : undefined;
}

export function ChatThread({ messages, status, error, isLoading, onSend, onRetry }: ChatThreadProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pinnedRef = useRef(true);
  const userCountRef = useRef(0);

  const onScroll = () => {
    const el = containerRef.current;
    if (!el) return;
    pinnedRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < PIN_THRESHOLD_PX;
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    // A new user message means the user wants to see the reply, so follow it again.
    const userCount = messages.filter((m) => m.role === "user").length;
    if (userCount > userCountRef.current) pinnedRef.current = true;
    userCountRef.current = userCount;
    if (pinnedRef.current) el.scrollTop = el.scrollHeight;
  }, [messages, error]);

  // Opening a saved conversation starts at its latest message.
  useEffect(() => {
    if (isLoading) return;
    pinnedRef.current = true;
    const el = containerRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [isLoading]);

  const lastIndex = messages.length - 1;
  const showEmpty = messages.length === 0 && !isLoading;

  return (
    <div ref={containerRef} onScroll={onScroll} className="flex-1 overflow-y-auto">
      <div className="mx-auto flex min-h-full max-w-3xl flex-col gap-6 px-4 py-6">
        {isLoading && <ThreadSkeleton />}

        {showEmpty && (
          <div className="my-auto flex flex-col items-center gap-8 py-8 text-center">
            <div>
              <h1 className="text-2xl font-semibold sm:text-3xl">How can I help you today?</h1>
              <p className="mt-2 text-zinc-500 dark:text-zinc-400">Pick a starter or type your own message.</p>
            </div>
            <div className="grid w-full gap-3 sm:grid-cols-2">
              {STARTER_PROMPTS.map(({ title, prompt }) => (
                <button
                  key={title}
                  type="button"
                  onClick={() => onSend(prompt)}
                  className="min-h-11 rounded-xl border border-zinc-200 p-4 text-left transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
                >
                  <span className="block font-medium">{title}</span>
                  <span className="mt-1 block text-sm text-zinc-500 dark:text-zinc-400">{prompt}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message, i) => (
          <MessageBubble
            key={i}
            message={message}
            activity={i === lastIndex && message.role === "assistant" ? activityFor(status, message) : undefined}
          />
        ))}

        {error && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
          >
            <span className="min-w-0 break-words">{error}</span>
            <button
              type="button"
              onClick={onRetry}
              className="min-h-11 shrink-0 rounded-md border border-current px-3 font-medium"
            >
              Retry
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function ThreadSkeleton() {
  return (
    <div role="status" aria-label="Loading conversation" className="flex animate-pulse flex-col gap-6">
      <div className="ml-auto h-10 w-2/3 rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
      <div className="flex flex-col gap-2">
        <div className="h-4 w-full rounded bg-zinc-200 dark:bg-zinc-800" />
        <div className="h-4 w-5/6 rounded bg-zinc-200 dark:bg-zinc-800" />
        <div className="h-4 w-2/3 rounded bg-zinc-200 dark:bg-zinc-800" />
      </div>
    </div>
  );
}
