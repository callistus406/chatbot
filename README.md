# AI Chatbot

A streaming OpenAI chatbot built with Next.js (App Router), MongoDB and Tailwind CSS. It keeps multiple saved conversations, lets you switch models mid-chat, and renders markdown with syntax-highlighted code.

See [docs/prd.md](docs/prd.md) for requirements and [docs/implementation-guide.md](docs/implementation-guide.md) for design decisions.

## Prerequisites

- Node.js 20.9 or newer
- An [OpenAI API key](https://platform.openai.com/api-keys)
- A MongoDB instance: local or [MongoDB Atlas](https://www.mongodb.com/atlas)

## Setup

```bash
npm install
cp .env.example .env.local
```

Edit `.env.local`:

| Variable | Description |
|---|---|
| `OPENAI_API_KEY` | Your OpenAI API key. Server-only. |
| `MONGODB_URI` | MongoDB connection string. Server-only. |

Both are read only in server code and are never sent to the browser. `.env.local` is gitignored.

### MongoDB: local

Run `mongod`, or use Docker:

```bash
docker run -d --name chatbot-mongo -p 27017:27017 mongo:7
```

Then use `MONGODB_URI=mongodb://localhost:27017/chatbot`.

### MongoDB: Atlas

1. Create a cluster and a database user.
2. Under **Network Access**, allow your IP address (or your host's IPs).
3. Copy the connection string from **Connect → Drivers** and set `MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/chatbot`.

The database and collection are created automatically on first use.

## Run

```bash
npm run dev      # development server on http://localhost:3000
npm run build    # production build
npm start        # serve the production build
npm run lint
```

## API

| Endpoint | Purpose |
|---|---|
| `POST /api/chat` | Body `{ conversationId?, message, model }`. Streams the reply as plain text and returns the conversation id in the `X-Conversation-Id` header. The server loads prior history from MongoDB, so the client sends only the new message. |
| `GET /api/conversations` | Conversation summaries, newest first. |
| `GET /api/conversations/[id]` | A conversation with all its messages. |
| `PATCH /api/conversations/[id]` | Update `title` and/or `model`. |
| `DELETE /api/conversations/[id]` | Delete a conversation. |

Supported models are listed in [src/lib/models.ts](src/lib/models.ts). The server rejects any model not on that list.

## Behavior notes

- Stopping a reply keeps the text streamed so far.
- If the model call fails, the user message is already saved. **Retry** resends it without duplicating it.
- The theme follows your system setting until you toggle it.

## Limitations

- **No authentication.** Anyone who can reach the app can read and delete every conversation. Add auth before exposing it publicly.
- The full conversation history is sent to the model on every turn, so very long chats will eventually hit the model's context limit.

## Troubleshooting

- **`Missing environment variable ...`**: `.env.local` is missing or the variable is empty. Restart the dev server after editing it.
- **Chats fail with "The model request failed"**: check `OPENAI_API_KEY` and your OpenAI account quota. Details are logged in the server console.
- **Mongo connection errors**: confirm `mongod` is running, or that your Atlas IP allowlist includes your address.
- **`Another next dev server is already running`**: stop the existing one, or pass a different port with `npm run dev -- -p 3001`.
