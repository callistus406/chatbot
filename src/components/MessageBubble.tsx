"use client";

import { memo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import { MODELS } from "@/lib/models";
import type { Message } from "@/types/chat";
import { CodeBlock } from "./CodeBlock";
import { GeneratedImages } from "./GeneratedImages";
import { SourceList } from "./SourceList";

const markdownComponents: Components = {
  // Never load remote images: injected text could leak chat content through an image URL.
  img: ({ alt }) => <span>{alt}</span>,
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  table: ({ children }) => (
    <div className="my-4 overflow-x-auto">
      <table>{children}</table>
    </div>
  ),
  a: ({ children, href }) => (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ),
};

function modelLabel(id: string): string {
  return MODELS.find((m) => m.id === id)?.label ?? id;
}

interface MessageBubbleProps {
  message: Message;
  /** Set while the reply is in progress: a status label, or "" to show only the pulsing dot. */
  activity?: string;
}

function MessageBubbleBase({ message, activity }: MessageBubbleProps) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl bg-indigo-50 px-4 py-2.5 text-zinc-900 dark:bg-indigo-500/15 dark:text-zinc-50">
          {message.content}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1">
      {message.model && (
        <span className="rounded-full border border-zinc-200 px-2 py-0.5 text-xs text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
          {modelLabel(message.model)}
        </span>
      )}
      {message.content && (
        <div className="markdown w-full min-w-0 break-words">
          <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]} components={markdownComponents}>
            {message.content}
          </ReactMarkdown>
        </div>
      )}
      {message.images && <GeneratedImages images={message.images} />}
      {activity !== undefined && (
        <span
          role="status"
          aria-label={activity ? undefined : "Assistant is thinking"}
          className="flex items-center gap-2 py-2 text-sm text-zinc-500 dark:text-zinc-400"
        >
          <span className="block size-2.5 animate-pulse rounded-full bg-zinc-400 dark:bg-zinc-500" />
          {activity}
        </span>
      )}
      {message.citations && <SourceList citations={message.citations} />}
    </div>
  );
}

// Only the streaming message changes identity per chunk, so memo keeps earlier messages from re-rendering.
export const MessageBubble = memo(MessageBubbleBase);
