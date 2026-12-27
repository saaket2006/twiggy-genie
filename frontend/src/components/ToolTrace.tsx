import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronRight, Loader2, Wrench, XCircle } from 'lucide-react';
import type { ToolTraceEntry } from '../types/api';

const REDACTED_KEY_FRAGMENTS = [
  'token',
  'authorization',
  'secret',
  'password',
  'api_key',
  'apikey',
  'cookie',
  'credential',
  'session',
  'bearer',
];

const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g;
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._\-+/=]+\b/gi;

export function sanitizeDisplay(value: unknown): unknown {
  if (typeof value === 'string') {
    return value
      .replace(JWT_PATTERN, '[redacted-jwt]')
      .replace(BEARER_PATTERN, 'Bearer [redacted]');
  }
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(sanitizeDisplay);
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    const lower = key.toLowerCase();
    if (REDACTED_KEY_FRAGMENTS.some((fragment) => lower.includes(fragment))) {
      clean[key] = '[redacted]';
    } else {
      clean[key] = sanitizeDisplay(val);
    }
  }
  return clean;
}

export function ToolTrace({ entries }: { entries: ToolTraceEntry[] }) {
  const [open, setOpen] = useState(false);

  if (!entries.length) return null;

  const runningCount = entries.filter((e) => e.status === 'running').length;
  const errorCount = entries.filter((e) => e.status === 'error').length;

  return (
    <div className="mt-2.5 overflow-hidden rounded-xl border border-[#E8E0D5] bg-[#FAF7F2]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-[#57534E] transition hover:bg-[#F4EFE7]"
      >
        <span className="inline-flex items-center gap-1.5">
          {open ? (
            <ChevronDown className="h-3.5 w-3.5 text-[#78716C]" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-[#78716C]" />
          )}
          <Wrench className="h-3.5 w-3.5 text-[#D94E28]" />
          Tool trace ({entries.length} {entries.length === 1 ? 'call' : 'calls'})
        </span>
        <span className="inline-flex items-center gap-1.5 text-[11px]">
          {runningCount > 0 ? (
            <span className="inline-flex items-center gap-1 text-[#D94E28]">
              <Loader2 className="h-3 w-3 animate-spin" /> Running
            </span>
          ) : errorCount > 0 ? (
            <span className="text-[#B91C1C]">{errorCount} blocked/error</span>
          ) : (
            <span className="text-[#1F6E52]">All ok</span>
          )}
        </span>
      </button>

      {open && (
        <div className="divide-y divide-[#E8E0D5] border-t border-[#E8E0D5] bg-white">
          {entries.map((entry) => (
            <div key={entry.id} className="px-3 py-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#1C1917]">
                  {entry.status === 'running' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D94E28]" />
                  ) : entry.status === 'error' ? (
                    <XCircle className="h-3.5 w-3.5 text-[#B91C1C]" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#1F6E52]" />
                  )}
                  {entry.tool}
                </div>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                    entry.status === 'ok'
                      ? 'bg-[#EAF4EF] text-[#1F6E52]'
                      : entry.status === 'error'
                      ? 'bg-[#FEE2E2] text-[#B91C1C]'
                      : 'bg-[#FDF0EB] text-[#D94E28]'
                  }`}
                >
                  {entry.status}
                </span>
              </div>
              {entry.summary && (
                <p className="mt-1 text-[11px] leading-snug text-[#57534E]">{entry.summary}</p>
              )}
              {entry.args && Object.keys(entry.args).length > 0 && (
                <pre className="mt-1.5 overflow-x-auto rounded-lg bg-[#FAF7F2] p-2 font-mono text-[10px] text-[#57534E]">
                  {JSON.stringify(sanitizeDisplay(entry.args), null, 2)}
                </pre>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
