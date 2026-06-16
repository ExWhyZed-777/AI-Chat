import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { createServer } from 'http';
import { WebSocketServer } from 'ws';
import { v4 as uuidv4 } from 'uuid';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const server = createServer(app);

// ─── Gemini API Setup ──────────────────────────────────────────────────────
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

// Detect key type and set correct auth header
// AQ. keys = Vertex AI style → use x-goog-api-key header
// AIzaSy keys = standard → use ?key= query param OR x-goog-api-key
function getGeminiHeaders() {
  return {
    'Content-Type': 'application/json',
    'x-goog-api-key': GEMINI_API_KEY   // works for BOTH key types
  };
}

function getGeminiUrl(endpoint) {
  return `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:${endpoint}`;
}

function buildContents(history) {
  // Gemini needs strictly alternating user/model turns
  // Merge consecutive same-role messages
  const merged = [];
  for (const msg of history) {
    const role = msg.role === 'assistant' ? 'model' : 'user';
    if (merged.length && merged[merged.length - 1].role === role) {
      merged[merged.length - 1].parts[0].text += '\n' + msg.content;
    } else {
      merged.push({ role, parts: [{ text: msg.content }] });
    }
  }
  // Must start with user
  while (merged.length && merged[0].role === 'model') merged.shift();
  return merged;
}

async function callGemini(history, systemPrompt) {
  const res = await fetch(getGeminiUrl('generateContent'), {
    method: 'POST',
    headers: getGeminiHeaders(),
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: buildContents(history),
      generationConfig: { maxOutputTokens: 2048, temperature: 0.7, topP: 0.9 }
    })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    console.error('[Gemini Error]', res.status, JSON.stringify(err?.error));
    throw new Error(err?.error?.message || `Gemini API returned ${res.status}`);
  }
  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text || 'No response';
}

async function callGeminiStream(history, systemPrompt, onChunk) {
  const res = await fetch(getGeminiUrl('streamGenerateContent?alt=sse'), {
    method: 'POST',
    headers: getGeminiHeaders(),
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: buildContents(history),
      generationConfig: { maxOutputTokens: 2048, temperature: 0.7, topP: 0.9 }
    })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    console.error('[Gemini Stream Error]', res.status, JSON.stringify(err?.error));
    throw new Error(err?.error?.message || `Gemini API returned ${res.status}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      if (line.startsWith('data: ')) {
        const raw = line.slice(6).trim();
        if (!raw || raw === '[DONE]') continue;
        try {
          const json = JSON.parse(raw);
          const chunk = json.candidates?.[0]?.content?.parts?.[0]?.text || '';
          if (chunk) { fullText += chunk; onChunk(chunk); }
        } catch {}
      }
    }
  }
  return fullText || 'No response received';
}

// ─── Security Middleware ───────────────────────────────────────────────────
app.use(helmet());
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  methods: ['GET', 'POST', 'DELETE'],
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please wait a minute.' }
});
app.use('/api/', apiLimiter);

// ─── Session Store ─────────────────────────────────────────────────────────
const sessions = new Map();
const SESSION_TTL = 2 * 60 * 60 * 1000;

setInterval(() => {
  const now = Date.now();
  for (const [id, s] of sessions.entries()) {
    if (now - s.lastActive > SESSION_TTL) sessions.delete(id);
  }
}, 15 * 60 * 1000);

function getOrCreateSession(id) {
  if (!sessions.has(id)) {
    sessions.set(id, { id, history: [], createdAt: Date.now(), lastActive: Date.now(), title: 'New Chat', messageCount: 0 });
  }
  const s = sessions.get(id);
  s.lastActive = Date.now();
  return s;
}

// ─── System Prompt ─────────────────────────────────────────────────────────
const SYSTEM_PROMPT = `You are Anas AI — a highly intelligent, friendly, and concise AI assistant.
- Be helpful, accurate, and direct.
- For code: always use markdown code blocks with language tags.
- For lists: use bullet points or numbered lists.
- Break down complex topics step by step.
- You remember everything in this conversation.
- Tone: Professional but warm.
Built by Mohammad Anas Inamdar as a final-year CS project.`;

// ─── Routes ────────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    model: 'gemini-2.5-flash',
    keyType: GEMINI_API_KEY?.startsWith('AQ.') ? 'Vertex-style (AQ.)' : 'Standard (AIzaSy)',
    keyLoaded: !!GEMINI_API_KEY,
    activeSessions: sessions.size,
    timestamp: new Date().toISOString()
  });
});

app.post('/api/sessions', (req, res) => {
  const sessionId = uuidv4();
  const s = getOrCreateSession(sessionId);
  res.json({ sessionId, createdAt: s.createdAt });
});

app.get('/api/sessions/:sessionId/history', (req, res) => {
  const s = sessions.get(req.params.sessionId);
  if (!s) return res.status(404).json({ error: 'Session not found' });
  res.json({ sessionId: s.id, history: s.history, title: s.title, messageCount: s.messageCount });
});

app.delete('/api/sessions/:sessionId', (req, res) => {
  sessions.delete(req.params.sessionId);
  res.json({ success: true });
});

// ─── Streaming Chat (SSE) ──────────────────────────────────────────────────
app.post('/api/chat/stream', async (req, res) => {
  const { message, sessionId, persona } = req.body;
  if (!message?.trim()) return res.status(400).json({ error: 'Message is required.' });
  if (message.length > 4000) return res.status(400).json({ error: 'Message too long.' });

  const sid = sessionId || uuidv4();
  const session = getOrCreateSession(sid);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Session-Id', sid);
  res.flushHeaders();

  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

  try {
    session.history.push({ role: 'user', content: message, timestamp: Date.now() });
    session.messageCount++;
    if (session.messageCount === 1) session.title = message.slice(0, 50);

    send('start', { sessionId: sid });

    const fullResponse = await callGeminiStream(
      session.history,
      persona || SYSTEM_PROMPT,
      (chunk) => send('chunk', { text: chunk })
    );

    session.history.push({ role: 'assistant', content: fullResponse, timestamp: Date.now() });
    send('done', { sessionId: sid, messageCount: session.messageCount });

  } catch (error) {
    console.error('[Stream Error]', error.message);
    let msg = 'AI service error. Please try again.';
    if (error.message.includes('403')) msg = 'API key rejected (403). Check your .env GEMINI_API_KEY.';
    if (error.message.includes('401')) msg = 'API key unauthorized (401). Check your .env GEMINI_API_KEY.';
    if (error.message.includes('quota')) msg = 'API quota exceeded. Try again later.';
    if (error.message.includes('API key')) msg = 'Invalid API key format.';
    send('error', { message: msg });
  } finally {
    res.end();
  }
});

// ─── Non-streaming fallback ────────────────────────────────────────────────
app.post('/api/chat', async (req, res) => {
  const { message, sessionId } = req.body;
  if (!message) return res.status(400).json({ error: 'Message required.' });
  const sid = sessionId || uuidv4();
  const session = getOrCreateSession(sid);
  try {
    session.history.push({ role: 'user', content: message, timestamp: Date.now() });
    const reply = await callGemini(session.history, SYSTEM_PROMPT);
    session.history.push({ role: 'assistant', content: reply, timestamp: Date.now() });
    session.messageCount++;
    res.json({ reply, sessionId: sid, messageCount: session.messageCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── WebSocket ─────────────────────────────────────────────────────────────
const wss = new WebSocketServer({ server });
const wsClients = new Map();

wss.on('connection', (ws) => {
  const clientId = uuidv4();
  wsClients.set(clientId, ws);
  ws.send(JSON.stringify({ type: 'connected', clientId }));
  ws.on('message', (data) => {
    try {
      const { type } = JSON.parse(data.toString());
      if (type === 'ping') ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
    } catch {}
  });
  ws.on('close', () => wsClients.delete(clientId));
});

// ─── Start ─────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════╗
║       Anas AI Chat Server Running        ║
╠══════════════════════════════════════════╣
║  HTTP  → http://localhost:${PORT}           ║
║  WS    → ws://localhost:${PORT}             ║
║  Key   → ${GEMINI_API_KEY?.startsWith('AQ.') ? 'AQ. (Vertex-style)  ' : 'AIzaSy (Standard)   '} ║
╚══════════════════════════════════════════╝
  `);
  console.log('[Key loaded]', GEMINI_API_KEY ? `YES (${GEMINI_API_KEY.slice(0,10)}...)` : 'NO - check .env!');
});

export default app;