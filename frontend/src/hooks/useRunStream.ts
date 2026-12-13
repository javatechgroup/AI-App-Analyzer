import { useEffect, useState } from 'react';
import { getStoredToken } from '../lib/api';

export function useRunStream(
  runId: number | undefined,
  active: boolean,
  onServerUpdate: () => void
): boolean {
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!runId || !active) {
      setConnected(false);
      return;
    }

    const token = getStoredToken();
    if (!token) return;

    const controller = new AbortController();

    // Reliable fallback refresh while run is active so UI never misses intermediate progress
    const fallbackTimer = window.setInterval(() => {
      onServerUpdate();
    }, 1500);

    async function connect() {
      try {
        const res = await fetch(`/api/runs/${runId}/stream`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          setConnected(false);
          return;
        }
        setConnected(true);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() ?? '';
          for (const frame of frames) {
            if (
              frame.includes('progress') ||
              frame.includes('test-cases-ready') ||
              frame.includes('report-ready') ||
              frame.includes('rca-ready')
            ) {
              onServerUpdate();
            }
          }
        }
      } catch {
        // stream closed or aborted
      } finally {
        setConnected(false);
      }
    }

    connect();
    return () => {
      window.clearInterval(fallbackTimer);
      controller.abort();
    };
  }, [runId, active, onServerUpdate]);

  return connected;
}
