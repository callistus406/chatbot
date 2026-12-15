"use client";

import { memo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import { MODELS } from "@/lib/models";
import type { Message } from "@/types/chat";
import { CodeBlock } from "./CodeBlock";

const markdownComponents: Components = {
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
  /** True while waiting for the first streamed token. */
  pending?: boolean;
}

function MessageBubbleBase({ message, pending = false }: MessageBubbleProps) {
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
      {pending ? (
        <span role="status" aria-label="Assistant is thinking" className="py-2">
          <span className="block size-2.5 animate-pulse rounded-full bg-zinc-400 dark:bg-zinc-500" />
        </span>
      ) : (
        <div className="markdown w-full min-w-0 break-words">
          <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]} components={markdownComponents}>
            {message.content}
          </ReactMarkdown>
        </div>
      )}
    </div>
  );
}

// Only the streaming message changes identity per chunk, so memo keeps earlier messages from re-rendering.
export const MessageBubble = memo(MessageBubbleBase);
