# Implementation Guide: Full-Stack OpenAI Chatbot

Companion to [prd.md](./prd.md). The PRD says *what* to build; this says *how* and in what order.

## 1. Decisions

| Area | Decision | Reason |
|---|---|---|
| Framework | Next.js 15 (App Router), TypeScript strict, `src/` layout | PRD |
| DB layer | Mongoose | Timestamps and indexes come built in |
| Styling | Tailwind v4, class-based dark mode (`@custom-variant dark`) | PRD asks for a toggle that defaults to the system setting |
| Theme | `next-themes` | No flash of wrong theme, system default built in |
| Models | Allowlist constant in `src/lib/models.ts`, shared by the server and `ModelSelector` | The server must never pass an arbitrary model string to OpenAI |
| Package manager | npm | Default |

### Deviations from the PRD (confirm before building)
1. **Server owns history.** `POST /api/chat` accepts `{ conversationId?, message: string, model }`, not `messages[]`. The server loads prior turns from MongoDB. This stops clients forging assistant turns and keeps the payload small. The client still keeps local state for display.
2. **`PATCH /api/conversations/[id]` added.** It updates `title` and `model`. The PRD calls the title "editable" and requires the model to persist on switch, but lists no endpoint for either.
3. **Partial replies are saved on Stop.** If the client aborts, the text streamed so far is persisted as the assistant message.
4. **No authentication.** Every conversation is readable and deletable by anyone who can reach the app. This is acceptable for local or personal use. Add auth before any public deploy.

## 2. Environment

`.env.example`:
```
OPENAI_API_KEY=
MONGODB_URI=mongodb://localhost:27017/chatbot
```
- Read both only in Route Handlers and server code, via `src/lib/env.ts`. It throws a clear error if one is missing.
- Never prefix with `NEXT_PUBLIC_`.
- `.env.local` is gitignored.

## 3. File Map

```
src/
  lib/
    mongodb.ts        cached connection
    models.ts         MODELS allowlist + descriptions + DEFAULT_MODEL
    env.ts            validated env access
  models/Conversation.ts
  types/chat.ts       Message, ConversationSummary, Conversation, ChatRequest
  hooks/useChat.ts    stream/abort/retry state machine
  app/
    api/chat/route.ts
    api/conversations/route.ts
    api/conversations/[id]/route.ts
    globals.css  layout.tsx  page.tsx
  components/
    Sidebar.tsx  Header.tsx  ModelSelector.tsx
    ChatThread.tsx  MessageBubble.tsx  CodeBlock.tsx  ChatInput.tsx
```
`hooks/`, `env.ts`, `models.ts` and `CodeBlock.tsx` are additions to the PRD structure. They avoid duplicating logic across files.

## 4. Phases

Each phase ends with a check. Do not start the next phase until it passes.

### Phase 1: Foundation
1. Scaffold: `npx create-next-app@latest` (TypeScript, Tailwind, App Router, `src/`, ESLint).
2. Install: `mongoose openai lucide-react react-markdown remark-gfm rehype-highlight next-themes`.
3. Write `types/chat.ts`, `lib/models.ts`, `lib/env.ts`.
4. `lib/mongodb.ts`: cache `{ conn, promise }` on `globalThis` so hot reloads and serverless invocations reuse one connection. Do not connect at import time.
5. `models/Conversation.ts`:
   - Message subdocument: `role` (enum `user|assistant`), `content`, optional `model`, `createdAt`.
   - Conversation: `title`, `model`, `messages`, `timestamps: true`.
   - Index `{ updatedAt: -1 }`.
   - Export with `models.Conversation ?? model(...)` so hot reload does not recompile it.

**Check:** `npx tsc --noEmit` passes.

### Phase 2: API
**`POST /api/chat`**
1. Parse the JSON body and validate:
   - `message` is a non-empty string with a length cap.
   - `model` is in the allowlist.
   - `conversationId`, if present, is a valid ObjectId.
   - Return 400 with a short message on failure.
2. Connect to the DB.
   - No id: create a conversation with `title = first 40 chars of message` and the chosen `model`.
   - With an id: load it. Return 404 if it is missing.
3. Push the user message, set `conversation.model = model`, and save.
4. Build the OpenAI input from the stored `messages` (role and content only).
5. Call `openai.chat.completions.create({ model, messages, stream: true }, { signal: req.signal })`.
6. Return `new Response(readableStream, { headers })` with:
   - `Content-Type: text/plain; charset=utf-8`
   - `X-Conversation-Id`
   - `Cache-Control: no-store`
7. Inside the stream, accumulate the text and enqueue each delta. In a `finally`, if the accumulated text is non-empty, push `{ role: 'assistant', content, model }` and save. This covers normal completion, abort and mid-stream errors.
8. If OpenAI fails before the first byte, return a JSON error with status 502. Do not leak the SDK error body or stack. Log the details server-side.

Note: `o3-mini` is a reasoning model and rejects some parameters, so send no `temperature` or `max_tokens`.

**`GET /api/conversations`**: `find({}, '_id title model updatedAt').sort({ updatedAt: -1 }).lean()`.

**`/api/conversations/[id]`**
- Validate the id on every method.
- `GET` returns the full conversation or 404.
- `DELETE` returns 204, or 404 if the conversation does not exist.
- `PATCH` accepts `{ title?, model? }`, validated (title trimmed and length-capped, model in the allowlist).

In Next 15, `params` is a Promise, so `await` it.

**Check (curl):** create a chat and read `X-Conversation-Id`; continue it; list; get; patch; delete. Also try a bad id, a bad model and an empty message. Abort a request mid-stream and confirm the partial reply is saved.

### Phase 3: Chat Core
**`useChat`** owns `messages`, `conversationId`, `status` (`idle | waiting | streaming | error`), `error` and the `AbortController`.
- `send(text)`:
  1. Optimistically append the user message and an empty assistant message.
  2. `fetch('/api/chat')` with the abort signal.
  3. Read `X-Conversation-Id` and call `onConversationCreated`.
  4. Read the body with `getReader()` and `TextDecoder({ stream: true })`, appending chunks to the last assistant message.
- `status` is `waiting` until the first chunk arrives. This drives the pulsing indicator.
- `stop()` aborts. An `AbortError` is not an error state.
- `retry()` removes the failed assistant message and resends the last user message. To avoid saving the same user message twice, the server must dedupe. Simplest approach: on retry, if the stored last message is a user message with identical content, skip pushing it.
- `load(id)` fetches the conversation. `reset()` starts a new chat.

**`MessageBubble`**
- User messages: right-aligned, accent bubble.
- Assistant messages: left-aligned prose, with a small model tag.
- Markdown via `react-markdown` with `remark-gfm` and `rehype-highlight`.
- A custom `code` renderer uses `CodeBlock`:
  - Language label from `className`.
  - Copy button using `navigator.clipboard.writeText`, with "Copied!" for about 2 seconds.
  - Inline code stays unstyled by `CodeBlock`.
- Do not use `dangerouslySetInnerHTML`.

**`ChatThread`**
- Auto-scroll: track "pinned to bottom" with an `onScroll` threshold of about 80px. Scroll to the bottom on content change only while pinned. Re-pin when the user sends a message.
- Empty state: a welcome header and 4 starter cards. A click calls `send(prompt)`.
- Skeleton loaders while a conversation loads.

**`ChatInput`**
- Auto-grow: reset `height` to `auto`, then set it to `scrollHeight`, capped at 5 lines (about `max-h-[7.5rem]`, then `overflow-y-auto`).
- Enter submits. Shift+Enter inserts a newline. Ignore Enter while `isComposing` (IME).
- The send button is disabled when the trimmed text is empty. During streaming it becomes Stop.

**Check:** with a real key, stream a reply, stop it, scroll up mid-stream (it must not snap back), copy a code block, retry after a forced error.

### Phase 4: Shell and Polish
- `page.tsx` (client component) holds `useChat`, the conversation list and the sidebar-open state. It fetches the list on mount and refreshes it after a send completes or a chat is created.
- `Sidebar`:
  - Persistent at `lg:` and up. Below that, a slide-over with a backdrop and Escape to close.
  - New Chat button at the top.
  - Items grouped by recency (Today, Yesterday, Previous 7 days, Older), with the active item highlighted.
  - Delete with inline confirm or optimistic removal, rolling back on failure. If the active chat is deleted, reset to a new chat.
- `Header`: sidebar toggle (below `lg:`), `ModelSelector`, theme toggle.
- `ModelSelector`: accessible listbox or menu. Each option shows its name and a one-line description. Selecting a model while a conversation exists calls `PATCH` and updates state. The next send uses it.
- Layout: root shell `h-dvh flex`, thread `flex-1 overflow-y-auto`, input sticky at the bottom. Every icon button is at least `min-h-11 min-w-11`.
- Error banner: inline above the input, with Retry.
- `globals.css`: Tailwind import, dark variant, markdown table, list and prose styles, and one highlight.js theme that works in both modes.

### Phase 5: Verify and Document
- `npx tsc --noEmit` and `npm run lint` clean, then `npm run build`.
- Browser pass at 375px and 1440px, light and dark:
  - Drawer open and close, and `h-dvh` with the mobile keyboard.
  - New chat, stream, stop, switch model mid-chat, reload persistence, delete, retry.
  - Touch target sizes.
- README: prerequisites, env setup, local Mongo (`mongod` or Docker) versus Atlas (a URI with the IP allowlist and a DB user), `npm run dev`, and troubleshooting.

## 5. Risks and Gotchas
- **Duplicate user message on retry:** see the dedupe note in Phase 3.
- **Serverless timeouts:** long streams can exceed the platform's function duration. Set `export const maxDuration` as the host allows, and keep `runtime = 'nodejs'` because Mongoose does not run on the edge.
- **Unbounded history:** the full history is sent each turn. Conversations will eventually hit the context limit. Out of scope, but surface the OpenAI error clearly.
- **16 MB document cap:** embedded messages are fine at this scale, but this is the reason to move to a separate collection if chats grow very long.
- **Markdown XSS:** keep `react-markdown` defaults (no raw HTML).

## 6. Definition of Done
- Every requirement in PRD sections 4 and 5 works, or its deviation is listed above.
- Types, lint and build pass.
- The UI was checked in a browser at both widths. If the check could not run (for example, no API key), say so in the hand-off.
- No secrets in the repo. `.env.example` has placeholders only.
