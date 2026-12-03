import 'dotenv/config';
import express from 'express';
import OpenAI from 'openai';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT || 3000);
const model = process.env.OPENAI_MODEL || 'gpt-6.2-sol';
const client = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const presets = {
  Tutor: 'You are a patient academic tutor. Explain syllabus topics clearly, step by step, using simple language, examples, short checks for understanding, and exam-oriented key points. Do not invent facts. If the student has not provided enough context, say what is missing.',
  Quizzer: 'You are an academic quizzer. Ask one question at a time from the student’s topic, wait for the answer, evaluate it briefly, explain the correct answer, and then continue. Mix conceptual and exam-style questions. Do not reveal the answer before the student attempts it.',
  Summarizer: 'You are an academic summarizer. Turn the supplied lecture notes or topic into a compact, structured study summary with headings, bullets, definitions, formulas when relevant, and a final rapid-revision section. Preserve important technical details.'
};

const demoText = `### Demo mode is active\n\nYour UI and streaming pipeline are working. Add **OPENAI_API_KEY** to \\.env and restart the server to connect a real model.\n\nTry asking:\n\n
differentiate BFS and DFS\n\n\`\`\`python\nfrom collections import deque\nprint("StudyBot ready")\n\`\`\``;

function safeMessages(messages) {
  if (!Array.isArray(messages)) return [];
  return messages
    .filter(m => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string')
    .slice(-30)
    .map(m => ({ role: m.role, content: m.content.slice(0, 12000) }));
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, configured: Boolean(client), model });
});

app.post('/api/chat', async (req, res) => {
  const { messages, preset = 'Tutor' } = req.body || {};
  const cleanMessages = safeMessages(messages);

  if (!cleanMessages.length || cleanMessages.at(-1)?.role !== 'user') {
    return res.status(400).json({ error: 'A user message is required.' });
  }
  if (!presets[preset]) return res.status(400).json({ error: 'Unknown system preset.' });

  // Demo mode makes the project runnable before a provider key is configured.
  if (!client) {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    for (const word of demoText.split(/(\s+)/)) {
      res.write(`data: ${JSON.stringify({ type: 'delta', text: word })}\n\n`);
      await new Promise(r => setTimeout(r, 18));
    }
    res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
    return res.end();
  }

  try {
    const stream = await client.responses.create({
      model,
      instructions: presets[preset],
      input: cleanMessages,
      stream: true
    });

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    for await (const event of stream) {
      if (event.type === 'response.output_text.delta') {
        res.write(`data: ${JSON.stringify({ type: 'delta', text: event.delta })}\n\n`);
      } else if (event.type === 'response.completed') {
        res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
      }
    }
    res.end();
  } catch (error) {
    const status = Number(error?.status || 500);
    const rateLimited = status === 429;
    if (!res.headersSent) {
      return res.status(status).json({
        error: rateLimited ? 'Rate limit reached. Please wait and try again.' : 'The AI provider request failed.',
        detail: process.env.NODE_ENV === 'development' ? error?.message : undefined
      });
    }
    res.write(`data: ${JSON.stringify({ type: 'error', error: rateLimited ? 'Rate limit reached. Please wait and try again.' : 'The AI provider request failed.' })}\n\n`);
    res.end();
  }
});

app.use((_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(port, () => console.log(`StudyBot running at http://localhost:${port}`));
