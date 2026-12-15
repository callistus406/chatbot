"use client";

import { Menu } from "lucide-react";
import type { ModelId } from "@/lib/models";
import { ModelSelector } from "./ModelSelector";
import { ThemeToggle } from "./ThemeToggle";

interface HeaderProps {
  model: ModelId;
  onModelChange: (model: ModelId) => void;
  onOpenSidebar: () => void;
}

export function Header({ model, onModelChange, onOpenSidebar }: HeaderProps) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-1 border-b border-zinc-200 px-2 dark:border-zinc-800">
      <button
        type="button"
        onClick={onOpenSidebar}
        aria-label="Open chat history"
        className="flex size-11 items-center justify-center rounded-lg hover:bg-zinc-100 lg:hidden dark:hover:bg-zinc-800"
      >
        <Menu className="size-5" />
      </button>
      <ModelSelector value={model} onChange={onModelChange} />
      <div className="ml-auto">
        <ThemeToggle />
      </div>
    </header>
  );
}
