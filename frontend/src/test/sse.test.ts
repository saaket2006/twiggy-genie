import { afterEach, describe, expect, it, vi } from 'vitest';
import { consumeSSEBuffer, parseSSEBlock, streamChat } from '../lib/sse';

describe('SSE parser', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('parses a typed JSON event block', () => {
    const evt = parseSSEBlock('event: tool_start\ndata: {"tool":"search_restaurants","args":{"city":"Bengaluru"}}');
    expect(evt).toEqual({
      event: 'tool_start',
      data: { tool: 'search_restaurants', args: { city: 'Bengaluru' } },
    });
  });

  it('ignores comment lines and returns null when no data exists', () => {
    expect(parseSSEBlock(': keep-alive')).toBeNull();
    expect(parseSSEBlock('event: status\n: ping')).toBeNull();
  });

  it('consumes complete chunks and keeps incomplete remainder', () => {
    const chunk =
      'event: status\ndata: {"step":"Searching"}\n\n' +
      'event: token\ndata: {"text":"Found "}\n\n' +
      'event: token\ndata: {"text":"3 places"';
    const { events, remainder } = consumeSSEBuffer(chunk);
    expect(events).toHaveLength(2);
    expect(events[0].event).toBe('status');
    expect(events[1].data).toEqual({ text: 'Found ' });
    expect(remainder).toBe('event: token\ndata: {"text":"3 places"');
  });

  it('reads non-OK plain text body without double-reading', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('Upstream gateway error', {
          status: 502,
          headers: { 'content-type': 'text/plain' },
        })
      )
    );

    await expect(
      streamChat({ message: 'hi', onEvent: () => undefined })
    ).rejects.toThrow('Upstream gateway error');
  });

  it('reads non-OK JSON body detail cleanly', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ detail: 'Rate limit exceeded' }), {
          status: 429,
          headers: { 'content-type': 'application/json' },
        })
      )
    );

    await expect(
      streamChat({ message: 'hi', onEvent: () => undefined })
    ).rejects.toThrow('Rate limit exceeded');
  });

  it('emits an error event if the stream ends without done', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode('event: token\ndata: {"text":"Partial"}\n\n'));
        controller.close();
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(stream, {
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
        })
      )
    );

    const events: Array<{ event: string; data: Record<string, unknown> }> = [];
    await streamChat({
      message: 'hi',
      onEvent: (evt) => events.push(evt),
    });

    expect(events[0]).toEqual({ event: 'token', data: { text: 'Partial' } });
    expect(events[1].event).toBe('error');
    expect(events[1].data.truncated).toBe(true);
  });
});
