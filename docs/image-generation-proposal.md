# Proposal: Image Generation for the Chatbot

Status: approved. Option A built; all phases done, Phases 1 to 4 tested against a mock. Date: 2026-12-17.

## 1. Summary

Add an **Image** toggle beside the Search toggle. When it is on, the chat model can call OpenAI's hosted `image_generation` tool in the Responses API, and the picture appears in the reply and is saved with the conversation.

**Phase 0 results** (real API, 2026-12-17, one request per row, 1024×1024 medium JPEG):

| Path | Works | Total time | Image size | Image output tokens |
|---|---|---|---|---|
| Tool via `gpt-4o-mini` | Yes | 9.2 s | 135 KB | 1,449 |
| Tool via `gpt-4o` | Yes | 7.9 s | 99 KB | 1,449 |
| `images.generate` | Yes | 7.7 s | 93 KB | 1,449 |

Both current models can call the tool, although the [tool guide](https://developers.openai.com/api/docs/guides/tools-image-generation) does not list them. So **option A** is chosen. At $30 per 1M output tokens, **one image costs about 4.3¢**, plus chat tokens. No organization verification error appeared.

Both models [shut down on 2027-01-14](https://developers.openai.com/api/docs/deprecations).

## 2. Scope

**In:** generate one image from a text request, show it, save it, download it, keep it after reload, delete it with its conversation.

**Not in v1:** editing a previous image, uploading images, size or quality pickers, partial-image previews, several images per reply, authentication.

## 3. Approach

| Option | For | Against |
|---|---|---|
| **A. Hosted tool in the Responses API** (recommended) | Reuses the current route, stream and toggle pattern. The model writes the image prompt and can still answer in text. Editing can be added later. | Depends on the chat model supporting the tool. You pay for chat tokens on top of the image. |
| B. Images API called directly (`images.generate`) | Works whatever the chat model is, including after January. Predictable. | Every message with the toggle on becomes a picture. No use of chat context. |

**Fallback:** if Phase 0 shows the current models cannot call the tool, use option B. The storage, stream event and UI work below is the same for both.

## 4. Image model and cost

Use `gpt-image-2.6-flare`, at 1024×1024, `medium` quality, JPEG output.

- OpenAI describes [Flare](https://developers.openai.com/api/docs/models/gpt-image-2.6-flare) as the fast one and [Sunburst](https://developers.openai.com/api/docs/models/gpt-image-2.6-sunburst) as the one for detailed work. Their token prices are identical.
- Older choices are shut down or going: `gpt-image-1`, `gpt-image-1-mini` and `gpt-image-1.5` have passed their shutdown dates, and `gpt-image-2` ends on 2027-02-10.

**Price:** $30 per 1M image output tokens, plus text and image input ([pricing](https://developers.openai.com/api/docs/pricing)). Phase 0 measured 1,449 output tokens per image, about **4.3¢**.

## 5. Design

### 5.1 User experience
- **Image** toggle (picture icon, 44px), off by default. Turning it on turns Search off, and the reverse.
- While working: "Creating an image…". The guide says complex prompts can take up to 2 minutes.
- The image appears in the reply with a Download button. Its alt text is the prompt used.

### 5.2 Request and tool
`POST /api/chat` gains `imageGeneration: boolean`. Sending it together with `webSearch` returns 400.

```ts
tools: [{
  type: "image_generation",
  model: "gpt-image-2.6-flare",
  size: "1024x1024",
  quality: "medium",
  output_format: "jpeg",
}],
max_tool_calls: 1,   // one image per reply
```

### 5.3 Stream events
Two additions to the existing newline-delimited JSON:

```
{"type":"generating_image"}
{"type":"image","image":{"id":"...","prompt":"..."}}
```

The server reads the finished base64 image from the `image_generation_call` output, stores it, and sends only its id to the browser.

### 5.4 Storage
Images must not go inside the conversation document: MongoDB caps a document at 16 MB, and loading a chat would download every picture.

| Item | Design |
|---|---|
| New `Image` collection | `{ conversationId, data: Buffer, contentType, prompt, createdAt }` |
| Message field | `images?: { id, prompt }[]` |
| `GET /api/images/[id]` | Returns the bytes with a long cache header |
| Delete conversation | Also deletes its images |

This needs no new dependency. If storage grows large, move the bytes to object storage.

### 5.5 Changes to current behavior
- **Image-only replies.** A reply is saved today only if it has text, and `content` is required. Both must allow a reply that is just an image.
- **History.** The model receives `[Generated image: <prompt>]` in place of the picture, so later messages make sense without resending bytes.
- **Time limit.** Test images took under 10 seconds, but the guide allows up to 2 minutes for complex prompts. Raise `maxDuration` from 60 to 180 seconds, if your host allows it.
- **Markdown images stay blocked.** Generated images are drawn by their own component from `message.images`, never from markdown.

## 6. Risks

| Risk | Mitigation |
|---|---|
| **Cost.** No login, so anyone who reaches the app can generate images on your account | Toggle off by default, one image per reply, an OpenAI project budget. Add auth before any public deploy. |
| Stop may not cancel billing for an image already in progress | Treat it as billed. Save the image if it finishes. |
| Prompt refused by moderation | Show a clear message, not a generic failure |
| Database growth | Images are deleted with their conversation |

## 7. Plan

| Phase | Work | Done when |
|---|---|---|
| 0. Spike (done) | A few real calls: the tool on each chat model, and `images.generate` | Option A or B chosen; time, size and cost recorded |
| 1. Storage (done) | `Image` model, image route, delete cascade, message field | curl serves a stored image; deleting a chat removes it |
| 2. Server (done) | Request flag, tool, events, save, history placeholder | curl shows both events; image-only replies are saved |
| 3. Client (done) | Toggle, progress state, image component, download | Browser check at 375px and 1440px, light and dark; image survives reload |
| 4. Verify and document (done) | Failure cases (refusal, timeout, Stop), README | Types, lint and build pass |

## 8. Decisions needed

| Question | Recommendation |
|---|---|
| Toggle, or let the model draw whenever it likes? | Toggle, off by default |
| Image and Search both on at once? | No, one at a time in v1 |
| Quality? | `medium` |
