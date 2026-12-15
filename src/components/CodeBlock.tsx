"use client";

import { Check, Copy } from "lucide-react";
import { isValidElement, useEffect, useState, type ReactNode } from "react";

type CopyState = "idle" | "copied" | "failed";

function extractText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractText).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return extractText(node.props.children);
  return "";
}

function extractLanguage(node: ReactNode): string {
  if (!isValidElement<{ className?: string }>(node)) return "";
  return /language-([\w+#-]+)/.exec(node.props.className ?? "")?.[1] ?? "";
}

export function CodeBlock({ children }: { children?: ReactNode }) {
  const [copyState, setCopyState] = useState<CopyState>("idle");

  useEffect(() => {
    if (copyState === "idle") return;
    const timer = setTimeout(() => setCopyState("idle"), 2000);
    return () => clearTimeout(timer);
  }, [copyState]);

  const copy = () => {
    navigator.clipboard
      .writeText(extractText(children).replace(/\n$/, ""))
      .then(() => setCopyState("copied"))
      .catch(() => setCopyState("failed"));
  };

  return (
    <div className="my-4 overflow-hidden rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-100">
      <div className="flex items-center justify-between border-b border-zinc-700 px-3 py-1 text-xs text-zinc-400">
        <span>{extractLanguage(children) || "code"}</span>
        <button
          type="button"
          onClick={copy}
          className="inline-flex min-h-11 items-center gap-1.5 rounded px-2 hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-zinc-400"
        >
          {copyState === "copied" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          <span aria-live="polite">
            {copyState === "copied" ? "Copied!" : copyState === "failed" ? "Copy failed" : "Copy"}
          </span>
        </button>
      </div>
      <pre className="overflow-x-auto p-4 text-sm leading-6">{children}</pre>
    </div>
  );
}
