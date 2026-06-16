import { useEffect, useRef, useState, useCallback } from 'react';

export function useWebSocket() {
  const ws = useRef(null);
  const [connected, setConnected] = useState(false);
  const reconnectTimer = useRef(null);
  const reconnectCount = useRef(0);

  const connect = useCallback(() => {
    if (ws.current?.readyState === WebSocket.OPEN) return;

    const wsUrl = `ws://${window.location.hostname}:5000`;
    ws.current = new WebSocket(wsUrl);

    ws.current.onopen = () => {
      setConnected(true);
      reconnectCount.current = 0;
    };

    ws.current.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        // Can add global message handling here
        if (data.type === 'pong') {
          // ping/pong working
        }
      } catch {}
    };

    ws.current.onclose = () => {
      setConnected(false);
      // Exponential backoff reconnect
      if (reconnectCount.current < 5) {
        const delay = Math.min(1000 * Math.pow(2, reconnectCount.current), 10000);
        reconnectCount.current++;
        reconnectTimer.current = setTimeout(connect, delay);
      }
    };

    ws.current.onerror = () => {
      ws.current?.close();
    };
  }, []);

  useEffect(() => {
    connect();
    return () => {
      clearTimeout(reconnectTimer.current);
      ws.current?.close();
    };
  }, [connect]);

  // Ping to keep alive
  useEffect(() => {
    const interval = setInterval(() => {
      if (ws.current?.readyState === WebSocket.OPEN) {
        ws.current.send(JSON.stringify({ type: 'ping' }));
      }
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  const send = useCallback((type, payload) => {
    if (ws.current?.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify({ type, payload }));
    }
  }, []);

  return { connected, send };
}
