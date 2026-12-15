"use client";

import { Check, Plus, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { ConversationSummary } from "@/types/chat";

interface SidebarProps {
  conversations: ConversationSummary[];
  activeId: string | null;
  isLoading: boolean;
  open: boolean;
  onClose: () => void;
  onNewChat: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

const GROUPS = ["Today", "Yesterday", "Previous 7 days", "Older"] as const;
type Group = (typeof GROUPS)[number];

function groupFor(updatedAt: string, now: Date): Group {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const t = new Date(updatedAt).getTime();
  const day = 24 * 60 * 60 * 1000;
  if (t >= startOfToday) return "Today";
  if (t >= startOfToday - day) return "Yesterday";
  if (t >= startOfToday - 7 * day) return "Previous 7 days";
  return "Older";
}

function groupConversations(conversations: ConversationSummary[]) {
  // The list is empty during prerender; reading the clock only with data keeps prerender deterministic.
  if (conversations.length === 0) return [];
  const now = new Date();
  const buckets = new Map<Group, ConversationSummary[]>();
  for (const c of conversations) {
    const group = groupFor(c.updatedAt, now);
    buckets.set(group, [...(buckets.get(group) ?? []), c]);
  }
  return GROUPS.flatMap((g) => (buckets.has(g) ? [{ group: g, items: buckets.get(g)! }] : []));
}

const iconButton =
  "flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-zinc-200 dark:hover:bg-zinc-800";

export function Sidebar({ conversations, activeId, isLoading, open, onClose, onNewChat, onSelect, onDelete }: SidebarProps) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={onClose} aria-hidden="true" />}
      <aside
        aria-label="Chat history"
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-zinc-200 bg-zinc-50 transition-[transform,visibility] dark:border-zinc-800 dark:bg-zinc-950 lg:static lg:translate-x-0 ${
          open ? "translate-x-0" : "max-lg:invisible max-lg:-translate-x-full"
        }`}
      >
        <div className="flex items-center gap-1 p-2">
          <button
            type="button"
            onClick={onNewChat}
            className="flex min-h-11 flex-1 items-center gap-2 rounded-lg border border-zinc-300 px-3 font-medium hover:bg-zinc-200 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            <Plus className="size-4" />
            New Chat
          </button>
          <button type="button" onClick={onClose} aria-label="Close chat history" className={`${iconButton} lg:hidden`}>
            <X className="size-5" />
          </button>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
          {isLoading && (
            <div role="status" aria-label="Loading conversations" className="flex animate-pulse flex-col gap-2 pt-2">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="h-9 rounded-lg bg-zinc-200 dark:bg-zinc-800" />
              ))}
            </div>
          )}

          {!isLoading && conversations.length === 0 && (
            <p className="px-3 pt-4 text-sm text-zinc-500 dark:text-zinc-400">No conversations yet.</p>
          )}

          {groupConversations(conversations).map(({ group, items }) => (
            <section key={group} className="pt-3">
              <h2 className="px-3 pb-1 text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                {group}
              </h2>
              <ul>
                {items.map((c) => {
                  const active = c._id === activeId;
                  const confirming = c._id === confirmingId;
                  return (
                    <li
                      key={c._id}
                      className={`group flex items-center rounded-lg ${
                        active ? "bg-zinc-200 dark:bg-zinc-800" : "hover:bg-zinc-100 dark:hover:bg-zinc-900"
                      }`}
                    >
                      {confirming ? (
                        <>
                          <span className="min-w-0 flex-1 truncate px-3 text-sm">Delete this chat?</span>
                          <button
                            type="button"
                            aria-label="Confirm delete"
                            onClick={() => {
                              setConfirmingId(null);
                              onDelete(c._id);
                            }}
                            className={`${iconButton} text-red-600 dark:text-red-400`}
                          >
                            <Check className="size-4" />
                          </button>
                          <button type="button" aria-label="Cancel delete" onClick={() => setConfirmingId(null)} className={iconButton}>
                            <X className="size-4" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onSelect(c._id)}
                            aria-current={active ? "true" : undefined}
                            className="min-h-11 min-w-0 flex-1 truncate rounded-lg px-3 text-left"
                          >
                            {c.title}
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${c.title}`}
                            onClick={() => setConfirmingId(c._id)}
                            className={`${iconButton} text-zinc-500 lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100`}
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </nav>
      </aside>
    </>
  );
}
