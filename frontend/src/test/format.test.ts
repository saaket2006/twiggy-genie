import { describe, expect, it } from 'vitest';
import {
  formatEta,
  formatINR,
  formatPriceBand,
  formatTimeRemaining,
  isExpired,
  maskToken,
  spiceLabel,
} from '../lib/format';

describe('format helpers', () => {
  it('formats INR amounts', () => {
    expect(formatINR(350)).toBe('₹350');
    expect(formatINR(2500)).toBe('₹2,500');
    expect(formatINR(null)).toBe('₹0');
  });

  it('formats price bands clamped to 1..4', () => {
    expect(formatPriceBand(1)).toBe('₹');
    expect(formatPriceBand(3)).toBe('₹₹₹');
    expect(formatPriceBand(9)).toBe('₹₹₹₹');
    expect(formatPriceBand(0)).toBe('₹');
  });

  it('formats ETA and spice labels', () => {
    expect(formatEta(28)).toBe('28 min');
    expect(formatEta(undefined)).toBe('—');
    expect(spiceLabel(0)).toBe('No heat');
    expect(spiceLabel(4)).toBe('Spicy');
    expect(spiceLabel(5)).toBe('Fiery');
  });

  it('formats expiry countdown and expired check', () => {
    const now = Date.parse('2026-12-25T10:00:00Z');
    expect(formatTimeRemaining('2026-12-25T10:02:05Z', now)).toBe('2:05');
    expect(isExpired('2026-12-25T09:59:59Z', now)).toBe(true);
    expect(isExpired('2026-12-25T10:05:00Z', now)).toBe(false);
  });

  it('masks bearer tokens safely', () => {
    const sample = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload.signature';
    const masked = maskToken(sample);
    expect(masked).toContain('••••••••');
    expect(masked).not.toBe(sample);
    expect(maskToken('')).toBe('');
  });
});
