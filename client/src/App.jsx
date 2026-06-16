import { useState, useEffect, useRef, useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';
import toast, { Toaster } from 'react-hot-toast';
import MessageRenderer from './components/MessageRenderer.jsx';
import { useWebSocket } from './hooks/useWebSocket.js';
import { sendMessageStream, deleteSession, checkHealth } from './api.js';

// ── Personas (Prompt Engineering showcase) ──────────────────────────────────
const PERSONAS = [
  { id: 'default', icon: '🤖', label: 'Default', prompt: null },
  {
    id: 'coder', icon: '💻', label: 'Code Expert',
    prompt: 'You are an expert software engineer. Focus on clean, efficient, well-commented code. Always suggest best practices and explain your reasoning. Use code blocks for all code.'
  },
  {
    id: 'teacher', icon: '📚', label: 'Teacher',
    prompt: 'You are a patient, clear teacher. Break down complex topics into simple steps. Use analogies, examples, and check understanding. Never assume prior knowledge.'
  },
  {
    id: 'interview', icon: '🎯', label: 'Interview Prep',
    prompt: 'You are a senior tech interviewer at a top company. Help the user practice coding interviews, system design, and behavioral questions. Give detailed feedback and suggest improvements.'
  },
  {
    id: 'resume', icon: '📄', label: 'Resume Coach',
    prompt: 'You are an expert technical recruiter and resume coach. Help improve resumes, write cover letters, and optimize for ATS systems. Give specific, actionable advice.'
  },
];

const SUGGESTIONS = [
  { icon: '💻', title: 'Explain React hooks', desc: 'useEffect, useState, useCallback...', q: 'Explain React hooks with examples: useEffect, useState, useCallback, and useMemo' },
  { icon: '🐍', title: 'Python ML snippet', desc: 'Scikit-learn classifier example', q: 'Show me a complete Python scikit-learn example: train a Random Forest classifier, evaluate with F1-score, and plot feature importance' },
  { icon: '🔧', title: 'System design', desc: 'Design a URL shortener', q: 'Design a URL shortener system (like bit.ly). Cover: API design, database schema, caching, scalability, and trade-offs' },
  { icon: '📝', title: 'ATS resume tip', desc: 'Optimize my bullet points', q: 'Give me the formula for writing ATS-optimized resume bullet points with examples' },
];

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function App() {
  const [sessions, setSessions] = useState(() => {
    const stored = localStorage.getItem('chat_sessions');
    return stored ? JSON.parse(stored) : [];
  });
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingMsgId, setStreamingMsgId] = useState(null);
  const [persona, setPersona] = useState(PERSONAS[0]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [serverOk, setServerOk] = useState(null);

  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);
  const abortRef = useRef(null);
  const { connected, send } = useWebSocket();

  // Save sessions to localStorage
  useEffect(() => {
    localStorage.setItem('chat_sessions', JSON.stringify(sessions));
  }, [sessions]);

  // Health check on mount
  useEffect(() => {
    checkHealth().then(h => setServerOk(!!h));
  }, []);

  // Auto scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Auto-resize textarea
  useEffect(() => {
    const ta = textareaRef.current;
    if (ta) {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 200) + 'px';
    }
  }, [input]);

  const startNewChat = useCallback(() => {
    const id = uuidv4();
    const newSession = { id, title: 'New Chat', createdAt: Date.now(), messageCount: 0 };
    setSessions(prev => [newSession, ...prev]);
    setActiveSessionId(id);
    setMessages([]);
    setSidebarOpen(false);
  }, []);

  const switchSession = useCallback((sessionId) => {
    const stored = localStorage.getItem(`messages_${sessionId}`);
    setMessages(stored ? JSON.parse(stored) : []);
    setActiveSessionId(sessionId);
    setSidebarOpen(false);
  }, []);

  const handleDeleteSession = useCallback(async (e, sessionId) => {
    e.stopPropagation();
    await deleteSession(sessionId);
    localStorage.removeItem(`messages_${sessionId}`);
    setSessions(prev => prev.filter(s => s.id !== sessionId));
    if (activeSessionId === sessionId) {
      setActiveSessionId(null);
      setMessages([]);
    }
    toast.success('Chat deleted');
  }, [activeSessionId]);

  // Persist messages per session
  useEffect(() => {
    if (activeSessionId && messages.length > 0) {
      localStorage.setItem(`messages_${activeSessionId}`, JSON.stringify(messages));
    }
  }, [messages, activeSessionId]);

  const sendMessage = useCallback(async (text) => {
    const messageText = (text || input).trim();
    if (!messageText || isStreaming) return;

    if (serverOk === false) {
      toast.error('Server is offline. Start the backend server first!', { duration: 5000 });
      return;
    }

    // Create session if needed
    let sessionId = activeSessionId;
    if (!sessionId) {
      sessionId = uuidv4();
      const newSession = { id: sessionId, title: messageText.slice(0, 50), createdAt: Date.now(), messageCount: 0 };
      setSessions(prev => [newSession, ...prev]);
      setActiveSessionId(sessionId);
    }

    // Add user message
    const userMsg = { id: uuidv4(), role: 'user', content: messageText, timestamp: Date.now() };
    setMessages(prev => [...prev, userMsg]);
    setInput('');

    // Add placeholder AI message
    const aiMsgId = uuidv4();
    setMessages(prev => [...prev, { id: aiMsgId, role: 'ai', content: '', timestamp: Date.now(), streaming: true }]);
    setIsStreaming(true);
    setStreamingMsgId(aiMsgId);

    // Notify via WebSocket
    send('typing', { sessionId });

    // Stream the response
    let fullContent = '';
    abortRef.current = sendMessageStream(
      messageText,
      sessionId,
      persona.prompt,
      {
        onChunk: (chunk) => {
          fullContent += chunk;
          setMessages(prev =>
            prev.map(m => m.id === aiMsgId ? { ...m, content: fullContent } : m)
          );
        },
        onDone: (meta) => {
          setMessages(prev =>
            prev.map(m => m.id === aiMsgId ? { ...m, streaming: false } : m)
          );
          setIsStreaming(false);
          setStreamingMsgId(null);
          // Update session title & count
          setSessions(prev => prev.map(s =>
            s.id === sessionId
              ? { ...s, title: messageText.slice(0, 50), messageCount: meta.messageCount }
              : s
          ));
        },
        onError: (err) => {
          toast.error(err);
          setMessages(prev => prev.filter(m => m.id !== aiMsgId));
          setIsStreaming(false);
          setStreamingMsgId(null);
        }
      }
    );
  }, [input, isStreaming, activeSessionId, persona, serverOk, send]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const stopStreaming = () => {
    abortRef.current?.();
    setIsStreaming(false);
    setStreamingMsgId(null);
    setMessages(prev => prev.map(m => m.streaming ? { ...m, streaming: false } : m));
  };

  const charCount = input.length;
  const charClass = charCount > 3800 ? 'danger' : charCount > 3000 ? 'warn' : '';

  return (
    <div className="app">
      <Toaster position="top-right" toastOptions={{
        style: { background: '#1a1a1a', color: '#f0f0f0', border: '1px solid #333' }
      }} />

      {/* Sidebar overlay (mobile) */}
      <div className={`sidebar-overlay ${sidebarOpen ? 'show' : ''}`} onClick={() => setSidebarOpen(false)} />

      {/* ── Sidebar ─────────────────────────────────── */}
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-header">
          <div className="sidebar-logo">
            <div className="logo-icon">🤖</div>
            <div className="logo-text"><span>Anas</span> AI</div>
          </div>
          <button className="new-chat-btn" onClick={startNewChat}>
            ✏️ New Chat
          </button>
        </div>

        {sessions.length > 0 && (
          <>
            <div className="sidebar-section-label">Recent Chats</div>
            <div className="chat-list">
              {sessions.map(s => (
                <div
                  key={s.id}
                  className={`chat-item ${s.id === activeSessionId ? 'active' : ''}`}
                  onClick={() => switchSession(s.id)}
                >
                  <span className="chat-item-title">💬 {s.title}</span>
                  <button
                    className="chat-item-delete"
                    onClick={(e) => handleDeleteSession(e, s.id)}
                    title="Delete chat"
                  >✕</button>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="sidebar-footer">
          <div className={`ws-dot ${connected ? '' : 'disconnected'}`} />
          {connected ? 'WebSocket Live' : 'WebSocket Offline'}
        </div>
      </aside>

      {/* ── Main ─────────────────────────────────────── */}
      <div className="chat-main">

        {/* Top bar */}
        <div className="topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button className="mobile-menu-btn" onClick={() => setSidebarOpen(true)}>☰</button>
            <div>
              <div className="topbar-title">
                {sessions.find(s => s.id === activeSessionId)?.title || 'Anas AI Assistant'}
              </div>
              <div className="topbar-subtitle">
                Powered by Gemini 2.5 Flash · {messages.length} messages
                {serverOk === false && ' · ⚠️ Server offline'}
              </div>
            </div>
          </div>
          <div className="topbar-actions">
            {isStreaming && (
              <button className="icon-btn" onClick={stopStreaming} title="Stop generating">
                ⏹ Stop
              </button>
            )}
            <button className="icon-btn" onClick={startNewChat} title="New chat">
              ✏️ New
            </button>
          </div>
        </div>

        {/* Persona bar */}
        <div className="persona-bar">
          {PERSONAS.map(p => (
            <button
              key={p.id}
              className={`persona-btn ${persona.id === p.id ? 'active' : ''}`}
              onClick={() => { setPersona(p); toast.success(`Switched to ${p.label} mode`); }}
            >
              {p.icon} {p.label}
            </button>
          ))}
        </div>

        {/* Messages */}
        <div className="messages-area">
          {messages.length === 0 ? (
            <div className="welcome">
              <div className="welcome-icon">🤖</div>
              <h1>Anas AI Assistant</h1>
              <p>
                Built with React, Node.js & Google Gemini API.
                Supports streaming, conversation history, and multiple AI personas.
              </p>
              <div className="suggestions">
                {SUGGESTIONS.map((s, i) => (
                  <div key={i} className="suggestion-card" onClick={() => sendMessage(s.q)}>
                    <div className="s-icon">{s.icon}</div>
                    <div className="s-title">{s.title}</div>
                    <div className="s-desc">{s.desc}</div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            messages.map(msg => (
              <div key={msg.id} className={`message ${msg.role}`}>
                <div className={`avatar ${msg.role}`}>
                  {msg.role === 'ai' ? '🤖' : '👤'}
                </div>
                <div>
                  <div className="bubble">
                    {msg.role === 'ai' ? (
                      <>
                        <MessageRenderer content={msg.content} isStreaming={msg.streaming} />
                        {msg.streaming && <span className="streaming-cursor" />}
                        {msg.streaming && msg.content === '' && (
                          <div className="typing-indicator">
                            <span/><span/><span/>
                          </div>
                        )}
                      </>
                    ) : (
                      <span style={{ whiteSpace: 'pre-wrap' }}>{msg.content}</span>
                    )}
                  </div>
                  <div className="message-meta">{formatTime(msg.timestamp)}</div>
                </div>
              </div>
            ))
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div className="input-wrapper">
          <div className="input-container">
            <textarea
              ref={textareaRef}
              className="chat-textarea"
              placeholder={`Message ${persona.label} AI... (Enter to send, Shift+Enter for new line)`}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
              maxLength={4000}
              disabled={isStreaming}
            />
            <button
              className="send-btn"
              onClick={() => sendMessage()}
              disabled={!input.trim() || isStreaming}
              title="Send message"
            >
              {isStreaming ? '⏳' : '▶'}
            </button>
          </div>
          <div className="input-footer">
            <span className="input-hint">
              {persona.icon} {persona.label} mode · Shift+Enter for new line
            </span>
            {input.length > 100 && (
              <span className={`char-count ${charClass}`}>{charCount}/4000</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
