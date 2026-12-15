# Project Specification: Full-Stack OpenAI Chatbot (Next.js + MongoDB)

## 1. Objective
Build a clean, responsive, and visually appealing full-stack AI chatbot using **Next.js (App Router)**, **MongoDB** for persistent multi-conversation storage, and the **OpenAI API**. The application must prioritize an intuitive user experience (UX), real-time token streaming, seamless mid-conversation model switching, and persistent chat history.

---

## 2. Tech Stack & Architecture
* **Framework:** Next.js 15+ (App Router) with TypeScript.
* **Database & ODM:** MongoDB (via `mongoose` or official `mongodb` driver) with a cached connection helper (`src/lib/mongodb.ts`) to prevent connection exhaustion across Next.js hot reloads and serverless invocations.
* **Styling & UI:** Tailwind CSS, `lucide-react` for icons, and `react-markdown` + `remark-gfm` + `rehype-highlight` for rich text and syntax-highlighted code blocks.
* **Backend API Layer:** Next.js Route Handlers under `src/app/api/` using the official `openai` Node.js SDK (`stream: true`).
* **Security:** Read `OPENAI_API_KEY` and `MONGODB_URI` strictly on the server inside Route Handlers and Server Components. Never expose secrets to Client Components (`"use client"`).

---

## 3. Data Schema (MongoDB)

Define a `Conversation` collection/model (`src/models/Conversation.ts`) with the following structure:
* `_id`: `ObjectId` (auto-generated)
* `title`: `String` (auto-generated from the first user prompt, truncated to ~40 chars, editable/deletable)
* `model`: `String` (tracks the last active OpenAI model for this thread, e.g., `"gpt-4o"`)
* `messages`: Array of embedded subdocuments:
  * `role`: `"user" | "assistant"`
  * `content`: `String`
  * `model`: `String` (optional—records which model generated each specific assistant response)
  * `createdAt`: `Date`
* `createdAt` / `updatedAt`: `Date` (managed via Mongoose `timestamps: true`, indexed on `updatedAt: -1` for fast sidebar sorting)

---

## 4. Core Functional Requirements

### A. Backend API Endpoints
1. **`POST /api/chat`:**
   * Accepts `{ conversationId?: string, messages: Message[], model: string }`.
   * If no `conversationId` is provided, creates a new `Conversation` document in MongoDB (generating an initial `title` from the first user message) and saves the incoming user message.
   * Streams the OpenAI completion back to the client via `ReadableStream`.
   * Once streaming finishes (or inside the stream completion callback), appends the complete `assistant` message (along with the `model` used) and updates `updatedAt` in MongoDB. Returns the `conversationId` in response headers (e.g., `X-Conversation-Id`) so newly created chats sync immediately on the client.
2. **`GET /api/conversations`:**
   * Returns a lightweight list of saved conversations sorted by `updatedAt` descending (`_id`, `title`, `model`, `updatedAt`) for the history sidebar.
3. **`GET /api/conversations/[id]` & `DELETE /api/conversations/[id]`:**
   * `GET`: Fetches the full message history for a selected conversation.
   * `DELETE`: Deletes a conversation from MongoDB.

### B. Conversation Section (Main Viewport)
* **Message Thread:**
  * Scrollable viewport displaying chronological `user` and `assistant` messages.
  * Distinct visual styling: user messages right-aligned in subtle accent bubbles; assistant responses left-aligned with clean prose formatting and a subtle tag showing which model generated that reply.
  * **Markdown & Code Blocks:** Render formatted Markdown (lists, bold text, tables, inline code) and fenced code blocks with language labels and a one-click **"Copy"** button with visual confirmation ("Copied!").
  * **Streaming & Auto-Scroll:** Render tokens incrementally as they arrive. Auto-scroll smoothly to the bottom during generation, but pause auto-scroll if the user manually scrolls up.
* **Empty State:**
  * When starting a fresh chat, display a centered welcome header and 3–4 clickable starter prompt cards that immediately create and submit a new conversation.
* **Message Input Area (Sticky Footer):**
  * Auto-expanding `<textarea>` (grows up to ~5 lines before scrolling internally).
  * Keyboard shortcuts: `Enter` submits the message; `Shift + Enter` inserts a newline.
  * Submit button (disabled when empty) that transforms into a **"Stop Generating"** button during active streaming, wired to an `AbortController`.

### C. Conversation History Sidebar
* **Responsive Drawer:**
  * Persistent left sidebar on desktop (`lg:` and up); collapsible slide-over drawer with backdrop on mobile/tablet screens.
  * Includes a prominent **"+ New Chat"** button at the top.
  * Lists past conversations from MongoDB grouped or sorted by recency (`updatedAt`), highlighting the active thread, with a hover/tap **Delete** icon button (with confirmation or optimistic UI update).

### D. Model Switcher
* **Placement:** Accessible in the sticky top header bar without cluttering the UI.
* **Supported Models:** Dropdown selector featuring OpenAI models (e.g., `gpt-4o`, `gpt-4o-mini`, `o3-mini`) with brief one-line capability descriptions.
* **Behavior:**
  * Switching models mid-conversation applies the selected model to all subsequent messages while preserving existing chat history and updating the conversation's active model in MongoDB.

---

## 5. UI/UX & Responsive Design Standards
* **Visual Aesthetic:** Modern, minimalist interface (inspired by ChatGPT/Claude) with crisp borders, generous spacing, and high-contrast typography. Include a Dark/Light mode toggle defaulting to system preference.
* **Mobile-First Responsiveness:**
  * Layout must adapt cleanly from `375px` mobile screens to `1440px+` desktops.
  * Use `h-dvh` (dynamic viewport height) on the root shell so mobile virtual keyboards and browser chrome never obscure the sticky input footer.
  * Ensure all interactive buttons (sidebar toggle, send/stop, delete chat) have at least `44x44px` touch targets.
* **Feedback & Error Handling:**
  * Show skeleton loaders when fetching conversation history and a subtle pulsing indicator before the first streamed token arrives.
  * Catch HTTP/DB/OpenAI errors gracefully and display an inline error banner with a **"Retry"** button.

---

## 6. Expected Next.js Project Structure & Deliverables
Generate clean, modular, strictly typed TypeScript code following this structure:
```text
├── .env.example                       # OPENAI_API_KEY=... & MONGODB_URI=...
├── src/
│   ├── lib/
│   │   └── mongodb.ts                 # Cached Mongoose/MongoDB connection singleton
│   ├── models/
│   │   └── Conversation.ts            # Mongoose schema & TypeScript model
│   ├── app/
│   │   ├── api/
│   │   │   ├── chat/
│   │   │   │   └── route.ts           # Streaming OpenAI + MongoDB persistence
│   │   │   └── conversations/
│   │   │       ├── route.ts           # GET all conversations
│   │   │       └── [id]/
│   │   │           └── route.ts       # GET single conversation, DELETE conversation
│   │   ├── globals.css                # Tailwind & Markdown styling
│   │   ├── layout.tsx                 # Root layout & font configuration
│   │   └── page.tsx                   # Main chat shell coordinating sidebar & thread
│   ├── components/
│   │   ├── Sidebar.tsx                # Collapsible chat history drawer & New Chat button
│   │   ├── Header.tsx                 # Mobile sidebar toggle, ModelSelector, Theme toggle
│   │   ├── ModelSelector.tsx          # Dropdown for switching OpenAI models
│   │   ├── ChatThread.tsx             # Scrollable message list & empty state cards
│   │   ├── MessageBubble.tsx          # User/Assistant styling, Markdown & Code copy button
│   │   └── ChatInput.tsx              # Auto-resizing textarea, Enter/Shift+Enter, Stop button
│   └── types/
│       └── chat.ts                    # Shared TypeScript interfaces
└── README.md                          # Setup, MongoDB Atlas/local URI, and run instructions