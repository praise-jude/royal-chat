"use client";

import { useEffect, useRef } from "react";

export type LiveEvent = { type: "chat" | "call"; conversationId?: string; signal?: { callId: string; n: number; data: unknown } };

/** Subscribes to the server's live event stream (SSE). The browser reconnects automatically if the connection drops. */
export function useLive(onEvent: (e: LiveEvent) => void) {
  const cb = useRef(onEvent);
  useEffect(() => {
    cb.current = onEvent;
  });
  useEffect(() => {
    const es = new EventSource("/api/events");
    es.onmessage = (m) => {
      try {
        cb.current(JSON.parse(m.data));
      } catch {}
    };
    return () => es.close();
  }, []);
}
