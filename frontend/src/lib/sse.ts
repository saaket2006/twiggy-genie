import { API_BASE, getStoredToken } from './api';
import type { SSEEvent } from '../types/api';

/**
 * Parse a single SSE block ("event: foo\ndata: {...}") into an SSEEvent.
 */
export function parseSSEBlock(block: string): SSEEvent | null {
  const lines = block.split(/\r?\n/);
  let eventName = 'message';
  const dataLines: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line || line.startsWith(':')) continue;
    if (line.startsWith('event:')) {
      eventName = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trimStart());
    }
  }

  if (dataLines.length === 0) return null;
  const joined = dataLines.join('\n');
  let parsed: Record<string, unknown>;
  try {
    const json = JSON.parse(joined);
    parsed = json && typeof json === 'object' ? (json as Record<string, unknown>) : { value: json };
  } catch {
    parsed = { text: joined };
  }

  return { event: eventName, data: parsed };
}

/**
 * Split an SSE buffer on blank lines and return parsed events + remainder.
 */
export function consumeSSEBuffer(buffer: string): { events: SSEEvent[]; remainder: string } {
  const parts = buffer.split(/\r?\n\r?\n/);
  const remainder = parts.pop() ?? '';
  const events: SSEEvent[] = [];

  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const evt = parseSSEBlock(trimmed);
    if (evt) events.push(evt);
  }

  return { events, remainder };
}

export interface StreamChatOptions {
  message: string;
  conversationId?: string | null;
  signal?: AbortSignal;
  onEvent: (event: SSEEvent) => void;
}

export async function streamChat({
  message,
  conversationId,
  signal,
  onEvent,
}: StreamChatOptions): Promise<void> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}/api/chat`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message,
      conversation_id: conversationId || undefined,
    }),
    signal,
  });

  if (!res.ok) {
    let errText = `Chat request failed (${res.status})`;
    try {
      const json = await res.json();
      if (json && typeof json.detail === 'string') errText = json.detail;
      else if (json && typeof json.message === 'string') errText = json.message;
    } catch {
      const text = await res.text().catch(() => '');
      if (text) errText = text;
    }
    throw new Error(errText);
  }

  if (!res.body) {
    throw new Error('Streaming response body is unavailable.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const { events, remainder } = consumeSSEBuffer(buffer);
      buffer = remainder;
      for (const evt of events) {
        onEvent(evt);
      }
    }

    buffer += decoder.decode();
    if (buffer.trim()) {
      const finalEvent = parseSSEBlock(buffer.trim());
      if (finalEvent) onEvent(finalEvent);
    }
  } finally {
    reader.releaseLock();
  }
}
