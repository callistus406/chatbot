# Proposal: Web Search for the Chatbot

Status: approved. All phases done; Phases 1 to 4 tested against a mock. Date: 2026-12-17.

## 1. Summary

Add opt-in web search using OpenAI's hosted `web_search` tool through the **Responses API**, with visible, clickable citations.

**The current models stay** (decided 2026-12-17). Known consequences, from [OpenAI's deprecations page](https://developers.openai.com/api/docs/deprecations):

| Model in the app | OpenAI status |
|---|---|
| `o3-mini` | Shut down 2026-10-23 (already past) |
| `gpt-4o` | Shuts down 2027-01-14 |
| `gpt-4o-mini` (default) | Shuts down 2027-01-14 |

Search therefore has a short life on these models: after 2027-01-14 none of the three will answer, with or without search. Changing the models later is a separate, small task.

## 2. Goals

- The user can turn web search on for a message.
- The model decides whether a search is needed.
- Answers that use the web show inline links and a source list, and these survive a reload.
- The UI shows when a search is running.
- Streaming, Stop, Retry and history keep working.

**Not in scope:** image search, deep research, domain filter settings, user location, file or document search, authentication.

## 3. Approach

| Option | For | Against |
|---|---|---|
| **A. Responses API + hosted `web_search`** (recommended) | Same API key, no search backend to build, citations returned, search is optional per turn | Requires moving off Chat Completions |
| B. Search model on Chat Completions (`gpt-5-search-api`) | Smallest code change | Always searches, one fixed model, no domain filters or full source list |
| C. Third-party search API with our own function tool | Control over results and provider | Another key and bill, plus a tool loop, fetching and citation logic to write and maintain |

Option A also makes a later model change easier, since some newer models require the Responses API for tools. Details: [web search guide](https://developers.openai.com/api/docs/guides/tools-web-search).

## 4. Models

`gpt-4o` and `gpt-4o-mini`. `o3-mini` was removed in Phase 1.

**Phase 0 results** (real API, 2026-12-17, one short request per row):

| Model | Plain reply | With search | First token with search | Input tokens with search |
|---|---|---|---|---|
| `gpt-4o-mini` | Works | Works | 4.6 s | 8,174 |
| `gpt-4o` | Works | Works | 2.2 s | 17,360 |
| `o3-mini` | 404 `model_not_found` | 404 `model_not_found` | n/a | n/a |

The Search toggle is enabled for `gpt-4o` and `gpt-4o-mini`. `o3-mini` could not answer at all, so it was removed.

## 5. Design

### 5.1 User experience
- A **Search** toggle (globe icon, 44px) beside the message input. Off by default.
- While searching: "Searching the web…" in place of the pulsing dot.
- Under a searched reply: a **Sources** list with title and domain, opening in a new tab.

### 5.2 Request
`POST /api/chat` gains one optional field: `webSearch: boolean`.

```ts
openai.responses.create({
  model,
  input: history,                 // { role, content }[] loaded from MongoDB
  stream: true,
  store: false,                   // the default is true (retained at least 30 days)
  ...(webSearch && {
    tools: [{ type: "web_search", user_location: { type: "approximate" } }],
    max_tool_calls: 3,            // caps cost per turn
  }),
}, { signal: req.signal });
```

`user_location` without location fields avoids the default of localizing results to the United States.

### 5.3 Stream protocol (breaking change)
The response is plain text today, which cannot carry status or citations. Change it to newline-delimited JSON:

```
{"type":"searching"}
{"type":"delta","text":"..."}
{"type":"citations","citations":[{"url":"...","title":"...","startIndex":0,"endIndex":0}]}
{"type":"error","message":"..."}
```

| Responses event | Sent to the client |
|---|---|
| `response.web_search_call.searching` | `searching` |
| `response.output_text.delta` | `delta` |
| `response.output_text.annotation.added` | collected, sent as `citations` |
| `response.failed`, stream errors | `error` |

The server and `useChat` must change together. The client has to buffer partial lines, because a network chunk can split one.

### 5.4 Data
Add one optional field to each message. Existing documents stay valid.

```ts
citations?: { url: string; title: string; startIndex: number; endIndex: number }[];
```

### 5.5 Citations
OpenAI requires that web-derived information shown to users has [clearly visible, clickable inline citations](https://developers.openai.com/api/docs/guides/tools-web-search).

Phase 0 showed that the reply text **already contains the inline markdown link** at exactly the annotated character range, for both working models. `react-markdown` renders it as is, so the app inserts nothing. The annotations supply the Sources list (title and URL). Only `http` and `https` URLs are rendered.

Event order seen: `web_search_call.searching`, then `output_text.delta`, with `output_text.annotation.added` during the text, then `response.completed`.

## 6. Risks

| Risk | Mitigation |
|---|---|
| **Data leak through injected web content.** A malicious page could get the model to emit a markdown image whose URL carries chat text. The app currently renders images, so the browser would request it automatically. | Disable image rendering in `MessageBubble`. Do this in Phase 1, before search ships. |
| Injected instructions change an answer | The model has no tool that writes or sends anything. Show sources so users can check. |
| **Cost.** There is no login, so anyone who reaches the app can spend your credit. | Toggle off by default, `max_tool_calls`, and an OpenAI project budget. Add auth before any public deploy. |
| Privacy: search queries are derived from the chat | Search only runs when the user turns it on. |
| Long searched replies exceed `maxDuration = 60` | Raise it to what the host allows. |
| Search context is limited to 128k tokens | Acceptable for now. Very long chats may fail with search on. |

## 7. Cost

[Pricing](https://developers.openai.com/api/docs/pricing): **$10 per 1,000 search calls** (about 1¢ each), **plus** the retrieved content billed as input tokens at the model's rate. One reply can make several calls. The amount of content per search varies, so measure real usage in Phase 0 before relying on an estimate.

## 8. Plan

| Phase | Work | Done when |
|---|---|---|
| 0. Spike (done) | Throwaway script with the real key: call all three models with and without search | Which models answer and which support search; event order, citation format, latency and token use recorded |
| 1. Migrate (done; mock-tested) | Move `/api/chat` to Responses, still plain text; disable images | A real chat works on each model that answered in Phase 0; Stop and Retry still work |
| 2. Search, server (done; mock-tested) | `webSearch` flag, NDJSON protocol, save citations | curl shows each event type; partial replies still saved on Stop |
| 3. Search, client (done; mock-tested) | NDJSON reader, toggle, searching state, citations and sources | Browser check at 375px and 1440px, light and dark; citations survive reload |
| 4. Verify and document (done) | Failure cases, README update | Types, lint and build pass |

Files touched: `lib/models.ts` (a per-model search-support flag only), `app/api/chat/route.ts`, `models/Conversation.ts`, `types/chat.ts`, `hooks/useChat.ts`, `ChatInput.tsx`, `MessageBubble.tsx`, `app/page.tsx`, `README.md`.

## 9. Decisions needed

| Question | Recommendation |
|---|---|
| Search toggle default? | Off |
| Keep the toggle on between messages? | Yes, until switched off or the page reloads |
| Let OpenAI retain responses (`store`)? | No |
