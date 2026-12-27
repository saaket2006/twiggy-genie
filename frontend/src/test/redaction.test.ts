import { describe, expect, it } from 'vitest';
import { sanitizeDisplay } from '../components/ToolTrace';

describe('ToolTrace sanitizeDisplay', () => {
  it('redacts sensitive keys and JWT/Bearer values', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMifQ.signature_value';
    const result = sanitizeDisplay({
      api_key: 'sk-123',
      apikey: 'sk-456',
      cookie: 'sid=abc',
      credential: 'cred-xyz',
      session_id: 'sess-1',
      bearer: 'something',
      note: `Header Bearer abc.def.ghi and token ${jwt}`,
      safe: 'Bengaluru',
    }) as Record<string, unknown>;

    expect(result.api_key).toBe('[redacted]');
    expect(result.apikey).toBe('[redacted]');
    expect(result.cookie).toBe('[redacted]');
    expect(result.credential).toBe('[redacted]');
    expect(result.session_id).toBe('[redacted]');
    expect(result.bearer).toBe('[redacted]');
    expect(result.note).toBe('Header Bearer [redacted] and token [redacted-jwt]');
    expect(result.safe).toBe('Bengaluru');
  });
});
