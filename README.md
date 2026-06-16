# 🤖 Anas AI Chat — Full-Stack AI Chat Application

A production-ready AI chat application built with **React**, **Node.js**, **Express**, **WebSockets**, and **Google Gemini API**.

![Tech Stack](https://img.shields.io/badge/React-18-blue) ![Node.js](https://img.shields.io/badge/Node.js-18+-green) ![Gemini](https://img.shields.io/badge/Gemini-1.5--Flash-orange) ![WebSocket](https://img.shields.io/badge/WebSocket-Live-purple)

---

## ✨ Features

- 🔥 **Streaming responses** — real-time token-by-token output using SSE
- 💬 **Conversation history** — multi-turn memory within each session
- 🎭 **5 AI Personas** — Default, Code Expert, Teacher, Interview Prep, Resume Coach
- ⚡ **WebSocket integration** — live connection status and real-time features
- 📝 **Markdown rendering** — full code highlighting with copy buttons
- 🔒 **Rate limiting & security** — helmet, CORS, request throttling
- 🛡️ **Prompt engineering** — custom system prompts per persona
- 📱 **Responsive UI** — mobile-first dark theme design
- 💾 **Session persistence** — chat history saved to localStorage
- 🚀 **Multiple chat sessions** — sidebar with session management

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Vite, React-Markdown, Syntax Highlighter |
| Backend | Node.js, Express.js, ES Modules |
| AI | Google Gemini 1.5 Flash API |
| Real-time | WebSockets (ws library), SSE Streaming |
| Security | Helmet, CORS, express-rate-limit |
| Styling | Pure CSS, CSS Variables, Mobile-first |

---

## 🚀 Quick Start

### Step 1 — Get a FREE Gemini API Key

1. Go to [https://aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey)
2. Sign in with Google → Click **"Create API Key"**
3. Copy the key (starts with `AIza...`)

### Step 2 — Set up the Backend

```bash
cd server
npm install

# Create environment file
cp .env.example .env
# Open .env and paste your Gemini API key:
# GEMINI_API_KEY=AIzaSy...your_key_here
```

### Step 3 — Set up the Frontend

```bash
cd client
npm install
```

### Step 4 — Run Both (Two terminals)

**Terminal 1 — Backend:**
```bash
cd server
npm run dev
# Server starts at http://localhost:5000
```

**Terminal 2 — Frontend:**
```bash
cd client
npm run dev
# App opens at http://localhost:5173
```

---

## 📁 Project Structure

```
ai-chat/
├── server/
│   ├── index.js          # Express server, Gemini API, WebSocket, SSE streaming
│   ├── .env.example      # Environment variables template
│   └── package.json
│
├── client/
│   ├── src/
│   │   ├── App.jsx                      # Main UI — chat, sessions, personas
│   │   ├── api.js                       # API service layer (streaming, sessions)
│   │   ├── index.css                    # Complete design system (dark theme)
│   │   ├── hooks/
│   │   │   └── useWebSocket.js          # WebSocket hook with auto-reconnect
│   │   └── components/
│   │       └── MessageRenderer.jsx      # Markdown + code syntax highlighting
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
│
├── package.json          # Root scripts
└── README.md
```

---

## 🔌 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Server health check |
| POST | `/api/sessions` | Create new chat session |
| GET | `/api/sessions/:id/history` | Get session message history |
| DELETE | `/api/sessions/:id` | Delete session |
| POST | `/api/chat/stream` | **Streaming chat** (SSE) |
| POST | `/api/chat` | Non-streaming chat (fallback) |
| WS | `ws://localhost:5000` | WebSocket connection |

---

## 🎭 AI Personas (Prompt Engineering)

| Persona | Description |
|---------|-------------|
| 🤖 Default | General-purpose intelligent assistant |
| 💻 Code Expert | Senior software engineer, best practices, clean code |
| 📚 Teacher | Patient, step-by-step explanations with analogies |
| 🎯 Interview Prep | Tech interviewer for coding + system design practice |
| 📄 Resume Coach | ATS optimization, resume writing, career advice |

---

## 🌐 Deployment

### Backend (Render — Free Tier)
1. Push to GitHub
2. Go to [render.com](https://render.com) → New Web Service
3. Connect repo → set `Root Directory: server`
4. Build command: `npm install`
5. Start command: `npm start`
6. Add environment variable: `GEMINI_API_KEY=your_key`

### Frontend (Vercel — Free)
1. Go to [vercel.com](https://vercel.com) → New Project
2. Connect repo → set `Root Directory: client`
3. Add environment variable: `VITE_API_URL=https://your-render-url.onrender.com`
4. Update `vite.config.js` proxy target to your Render URL

---

## 📊 Key Technical Concepts Demonstrated

- **LLM Integration** — Google Gemini API with multi-turn conversation
- **Prompt Engineering** — System prompts + persona switching
- **Server-Sent Events (SSE)** — Real-time streaming without polling
- **WebSockets** — Bidirectional real-time communication
- **REST API Design** — Stateful session management
- **React Hooks** — useState, useEffect, useCallback, useRef, custom hooks
- **Rate Limiting** — API protection with express-rate-limit
- **Security** — CORS, Helmet headers, input validation
- **Responsive Design** — CSS variables, mobile-first layout

---

## 👨‍💻 Author

**Mohammad Anas Zakirhusen Inamdar**  
B.E. Computer Science — PVPIT, Sangli  
📧 inamdaranas8@gmail.com  
🔗 [github.com/anasinamdar](https://github.com/anasinamdar)  
🔗 [linkedin.com/in/anasinamdar](https://linkedin.com/in/anasinamdar)
