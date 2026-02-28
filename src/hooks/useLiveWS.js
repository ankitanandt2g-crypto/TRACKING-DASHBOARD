import { useEffect, useMemo, useRef, useState } from "react";

export default function useLiveWS(url) {
  const wsRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const [byId, setById] = useState({}); // latest data by trolley id

  useEffect(() => {
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => setConnected(true);
    ws.onclose = () => setConnected(false);
    ws.onerror = () => setConnected(false);

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);

        // ignore status messages
        if (!msg || !msg.id) return;

        setById((prev) => ({
          ...prev,
          [msg.id]: {
            ...prev[msg.id],
            ...msg,
            x: Number(msg.x ?? 100),
            y: Number(msg.y ?? 100),
            speed: Number(msg.speed ?? 0),
            moving: msg.moving === 1 || msg.moving === true,
            zone: msg.zone ?? "Unknown",
          },
        }));
      } catch (e) {
        // ignore invalid json
      }
    };

    return () => {
      try {
        ws.close();
      } catch {}
    };
  }, [url]);

  const updates = useMemo(() => Object.values(byId), [byId]);

  return { connected, updates };
}