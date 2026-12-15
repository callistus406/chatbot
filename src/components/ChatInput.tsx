"use client";

import { ArrowUp, Square } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

interface ChatInputProps {
  isStreaming: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
}

export function ChatInput({ isStreaming, onSend, onStop }: ChatInputProps) {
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
        <textarea
          ref={textareaRef}
          value={value}
          rows={1}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Message the assistant…"
          aria-label="Message"
          className="max-h-[8.75rem] min-h-11 flex-1 resize-none bg-transparent px-2 py-2.5 leading-6 outline-none placeholder:text-zinc-400"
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
