"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { ChatInput } from "@/components/ChatInput";
import { ChatThread } from "@/components/ChatThread";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { useChat } from "@/hooks/useChat";
import { DEFAULT_MODEL, isModelId, type ModelId } from "@/lib/models";
import type { ChatTool, ConversationSummary } from "@/types/chat";

async function fetchConversations(): Promise<ConversationSummary[]> {
  const res = await fetch("/api/conversations");
  if (!res.ok) throw new Error(`Failed to load conversations (${res.status}).`);
  return res.json();
}

export default function Home() {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [model, setModel] = useState<ModelId>(DEFAULT_MODEL);
  const [tool, setTool] = useState<ChatTool>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const listRequestRef = useRef(0);

  const refreshConversations = useCallback(async () => {
    const requestId = ++listRequestRef.current;
    try {
      const list = await fetchConversations();
      if (listRequestRef.current === requestId) setConversations(list);
    } catch {
      if (listRequestRef.current === requestId) setNotice("Couldn't load your chat history.");
    }
  }, []);

  const chat = useChat({ onConversationCreated: refreshConversations, onSettled: refreshConversations });
  const isStreaming = chat.status !== "idle" && chat.status !== "error";

  useEffect(() => {
    let cancelled = false;
    fetchConversations()
      .then((list) => !cancelled && setConversations(list))
      .catch(() => !cancelled && setNotice("Couldn't load your chat history."))
      .finally(() => !cancelled && setListLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const closeSidebar = useCallback(() => setSidebarOpen(false), []);

  const selectConversation = async (id: string) => {
    closeSidebar();
    if (id === chat.conversationId) return;
    const conversation = await chat.load(id);
    if (conversation && isModelId(conversation.model)) setModel(conversation.model);
  };

  const newChat = () => {
    chat.reset();
    closeSidebar();
  };

  const changeModel = async (next: ModelId) => {
    const previous = model;
    setModel(next);
    // Before the first message there is nothing to persist; the first send records the model.
    if (!chat.conversationId) return;
    try {
      const res = await fetch(`/api/conversations/${chat.conversationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: next }),
      });
      if (!res.ok) throw new Error();
      void refreshConversations();
    } catch {
      setModel(previous);
      setNotice("Couldn't switch models. Please try again.");
    }
  };

  const deleteConversation = async (id: string) => {
    const previous = conversations;
    setConversations((list) => list.filter((c) => c._id !== id));
    if (id === chat.conversationId) chat.reset();
    try {
      const res = await fetch(`/api/conversations/${id}`, { method: "DELETE" });
      if (!res.ok && res.status !== 404) throw new Error();
    } catch {
      setConversations(previous);
      setNotice("Couldn't delete that chat. Please try again.");
    }
  };

  return (
    <div className="flex h-dvh">
      <Sidebar
        conversations={conversations}
        activeId={chat.conversationId}
        isLoading={listLoading}
        open={sidebarOpen}
        onClose={closeSidebar}
        onNewChat={newChat}
        onSelect={selectConversation}
        onDelete={deleteConversation}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header model={model} onModelChange={changeModel} onOpenSidebar={() => setSidebarOpen(true)} />
        {notice && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 border-b border-amber-300 bg-amber-50 px-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100"
          >
            <span className="py-2">{notice}</span>
            <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss" className="flex size-11 shrink-0 items-center justify-center">
              <X className="size-4" />
            </button>
          </div>
        )}
        <ChatThread
          messages={chat.messages}
          status={chat.status}
          error={chat.error}
          isLoading={chat.isLoading}
          onSend={(text) => chat.send(text, model, tool)}
          onRetry={() => chat.retry(model, tool)}
        />
        <ChatInput
          tool={tool}
          onToolChange={setTool}
          isStreaming={isStreaming} onSend={(text) => chat.send(text, model, tool)} onStop={chat.stop} />
      </div>
    </div>
  );
}
