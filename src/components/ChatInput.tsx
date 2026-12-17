"use client";

import { ArrowUp, Globe, ImageIcon, Square, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { ChatTool } from "@/types/chat";

const TOOLS: { id: Exclude<ChatTool, null>; name: string; label: string; icon: LucideIcon }[] = [
  { id: "search", name: "Web search", label: "Search", icon: Globe },
  { id: "image", name: "Image generation", label: "Image", icon: ImageIcon },
];

interface ChatInputProps {
  isStreaming: boolean;
  tool: ChatTool;
  onToolChange: (tool: ChatTool) => void;
  onSend: (text: string) => void;
  onStop: () => void;
}

export function ChatInput({ isStreaming, tool, onToolChange, onSend, onStop }: ChatInputProps) {
  const [value, setValue] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const canSend = value.trim().length > 0 && !isStreaming;

  // Grow with content; the max-height class caps it at ~5 lines, then it scrolls.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  const submit = () => {
    if (!canSend) return;
    onSend(value);
    setValue("");
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    submit();
  };

  return (
    <div className="border-t border-zinc-200 bg-background px-4 py-3 dark:border-zinc-800">
      <form
        className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-zinc-300 bg-background p-2 focus-within:border-zinc-500 dark:border-zinc-700 dark:focus-within:border-zinc-500"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {TOOLS.map(({ id, name, label, icon: Icon }) => {
          const on = tool === id;
          return (
            <button
              key={id}
              type="button"
              // Only one tool at a time: choosing one replaces the other.
              onClick={() => onToolChange(on ? null : id)}
              aria-pressed={on}
              aria-label={name}
              title={`${name} is ${on ? "on" : "off"}`}
              className={`flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl px-2.5 text-sm font-medium ${
                on
                  ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200"
                  : "text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              }`}
            >
              <Icon className="size-5" />
              {/* No room for the word on phones; the filled background still marks the active tool. */}
              {on && <span className="hidden sm:inline">{label}</span>}
            </button>
          );
        })}
        <textarea
          ref={textareaRef}
          value={value}
          rows={1}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={tool === "image" ? "Describe an image…" : "Ask anything…"}
          aria-label="Message"
          className="max-h-[8.75rem] min-h-11 min-w-0 flex-1 resize-none bg-transparent px-2 py-2.5 leading-6 outline-none placeholder:text-zinc-400"
        />
        {isStreaming ? (
          <button
            type="button"
            onClick={onStop}
            aria-label="Stop generating"
            className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-foreground text-background"
          >
            <Square className="size-4 fill-current" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!canSend}
            aria-label="Send message"
            className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-foreground text-background disabled:opacity-30"
          >
            <ArrowUp className="size-5" />
          </button>
        )}
      </form>
    </div>
  );
}
