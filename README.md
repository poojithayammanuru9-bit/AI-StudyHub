# StudyBot — Academic AI Chatbot Web Interface

A responsive academic study assistant with:

- Saved chat sessions in browser localStorage
- Tutor / Quizzer / Summarizer system presets
- Streaming assistant messages over Server-Sent Events (SSE)
- Markdown rendering and fenced code blocks
- Backend API relay so the browser never receives the provider API key
- Clear API, error, and 429 rate-limit states
- Demo mode when no API key is configured
- Mobile sidebar and responsive layout

## 1. Run locally

Requirements: Node.js 20+

```bash
npm install
cp .env.example .env
# edit .env and add OPENAI_API_KEY
npm start
```

Open `http://localhost:3000`.

If you leave the key empty, the app runs in demo streaming mode so students can inspect the UI without spending API credits.

## 2. Architecture

```text
Browser UI
   |
   | POST /api/chat (messages + selected preset)
   v
Express backend / API relay
   |
   | server-side Authorization header
   v
AI provider Responses API
   |
   | streaming text deltas
   v
Express SSE stream
   |
   v
Browser renders Markdown incrementally
```

## 3. Conversation state schema

```js
{
  id: "uuid",
  title: "Compiler phases",
  createdAt: 1730000000000,
  updatedAt: 1730000001000,
  preset: "Tutor",
  messages: [
    { role: "user", content: "Explain compiler phases" },
    { role: "assistant", content: "..." }
  ]
}
```

The UI stores sessions in `localStorage` for this student-project version. A production deployment should store conversations in a database after authenticating users.

## 4. Why streaming works

The server asks the model for a stream instead of waiting for the complete answer. As text deltas arrive, the backend forwards each small piece as an SSE `data:` event. The browser appends each delta and re-renders Markdown. This creates the familiar type-as-it-arrives effect.

## 5. API key security

Never put `OPENAI_API_KEY` in `public/app.js`, HTML, or a `VITE_*` browser environment variable. Anything shipped to the browser can be inspected by the user.

The browser only calls `/api/chat`. The Express server reads `OPENAI_API_KEY` from `.env` and attaches it to the provider request. In production also add authentication, per-user authorization, server-side rate limiting, request-size limits, logging/monitoring, and HTTPS.

## 6. Rate-limit handling

The backend detects HTTP 429 responses and sends a clear rate-limit message. The frontend displays a dedicated warning card. Do not automatically retry rapidly: wait, use exponential backoff where appropriate, and enforce your own application-level limits.

## 7. Files

- `public/index.html` — semantic UI structure
- `public/styles.css` — responsive visual system
- `public/app.js` — client state, session persistence, SSE reader, Markdown rendering
- `server.js` — secure API relay and streaming endpoint
- `.env.example` — configuration template

## 8. Important production note

The included localStorage session store is intentionally simple for learning. Do not treat it as a secure multi-user persistence layer. Add authentication and server-side storage before deploying for a class or institution.
