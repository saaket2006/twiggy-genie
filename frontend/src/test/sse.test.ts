import { describe, expect, it } from 'vitest';
import { consumeSSEBuffer, parseSSEBlock } from '../lib/sse';

describe('SSE parser', () => {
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
});
