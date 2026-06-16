const BASE_URL = '/api';

// Create a new chat session
export async function createSession() {
  const res = await fetch(`${BASE_URL}/sessions`, { method: 'POST' });
  if (!res.ok) throw new Error('Failed to create session');
  return res.json();
}

// Load session history
export async function getHistory(sessionId) {
  const res = await fetch(`${BASE_URL}/sessions/${sessionId}/history`);
  if (!res.ok) throw new Error('Failed to load history');
  return res.json();
}

// Delete a session
export async function deleteSession(sessionId) {
  await fetch(`${BASE_URL}/sessions/${sessionId}`, { method: 'DELETE' });
}

// Send message with streaming (SSE)
// onChunk(text) called for each chunk
// onDone(meta) called when finished
// onError(msg) called on error
// Returns an abort function
export function sendMessageStream(message, sessionId, persona, { onChunk, onDone, onError }) {
  const controller = new AbortController();

  fetch(`${BASE_URL}/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, sessionId, persona }),
    signal: controller.signal,
  }).then(async (res) => {
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Server error' }));
      onError(err.error || 'Server error');
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop(); // keep incomplete line

      for (const line of lines) {
        if (line.startsWith('event: ')) continue;
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            if (data.text !== undefined) onChunk(data.text);
            if (data.sessionId && data.messageCount !== undefined) onDone(data);
            if (data.message && line.includes('error')) onError(data.message);
          } catch {}
        }
      }
    }
  }).catch(err => {
    if (err.name !== 'AbortError') onError('Connection failed. Is the server running?');
  });

  return () => controller.abort();
}

// Health check
export async function checkHealth() {
  try {
    const res = await fetch(`${BASE_URL}/health`);
    return res.ok ? res.json() : null;
  } catch {
    return null;
  }
}
