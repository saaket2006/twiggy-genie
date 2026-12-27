import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { GENIE_SCENARIOS } from '../../data/landingData';
import { formatINR } from '../../lib/format';

export function GenieDemoCard() {
  const [activeId, setActiveId] = useState(GENIE_SCENARIOS[0].id);
  const scenario =
    GENIE_SCENARIOS.find((item) => item.id === activeId) ?? GENIE_SCENARIOS[0];

  return (
    <div className="rounded-3xl border border-[#E8E0D5] bg-white shadow-warm-lg">
      {/* Scenario selector tabs */}
      <div className="flex flex-col gap-3 border-b border-[#E8E0D5] bg-[#F4EFE7]/70 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div
          role="tablist"
          aria-label="Genie example scenarios"
          className="flex flex-wrap gap-1.5"
        >
          {GENIE_SCENARIOS.map((item) => {
            const active = item.id === scenario.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                id={`genie-tab-${item.id}`}
                aria-selected={active}
                aria-controls={`genie-panel-${item.id}`}
                onClick={() => setActiveId(item.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E28] ${
                  active
                    ? 'bg-[#1C1917] text-[#FAF7F2]'
                    : 'bg-white text-[#57534E] hover:bg-[#FAF7F2] hover:text-[#1C1917]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1F6E52]">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Example preview · no live order placed
        </span>
      </div>

      {/* Active scenario panel */}
      <div
        role="tabpanel"
        id={`genie-panel-${scenario.id}`}
        aria-labelledby={`genie-tab-${scenario.id}`}
        className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-8"
      >
        {/* Conversation column */}
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E]">
            <span className="font-medium text-[#1C1917]">{scenario.summary}</span>
            <span className="rounded-full bg-[#EAF4EF] px-2.5 py-1 text-[11px] font-semibold text-[#1F6E52]">
              {scenario.profileTag}
            </span>
          </div>

          <div className="space-y-4">
            {/* User message */}
            <div className="ml-auto max-w-[88%] rounded-2xl rounded-tr-sm bg-[#1C1917] px-4 py-3 text-sm leading-relaxed text-[#FAF7F2]">
              {scenario.userPrompt}
            </div>

            {/* Genie reply */}
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FDF0EB] text-[#D94E28]">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="space-y-3">
                <p className="rounded-2xl rounded-tl-sm border border-[#E8E0D5] bg-[#FAF7F2] px-4 py-3 text-sm leading-relaxed text-[#1C1917]">
                  {scenario.assistantReply}
                </p>

                {scenario.blockedNote && (
                  <p className="flex items-center gap-2 rounded-xl border border-[#B91C1C]/20 bg-[#FEE2E2]/60 px-3 py-2 text-xs text-[#991B1B]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{scenario.blockedNote}</span>
                  </p>
                )}

                <ul className="space-y-1.5 pt-1">
                  {scenario.checks.map((check) => (
                    <li
                      key={check.label}
                      className="flex items-start gap-2 text-xs text-[#57534E]"
                    >
                      <CheckCircle2
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1F6E52]"
                        aria-hidden="true"
                      />
                      <span>
                        <strong className="font-semibold text-[#1C1917]">
                          {check.label}:
                        </strong>{' '}
                        {check.detail}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* Cart preview & confirmation gate column */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#E8E0D5] bg-[#FAF7F2] p-5">
          <div>
            <div className="flex items-center justify-between border-b border-[#E8E0D5] pb-3">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#1C1917]">
                <ShoppingBag className="h-4 w-4 text-[#D94E28]" aria-hidden="true" />
                Order Preview
              </div>
              <span className="text-xs font-medium text-[#78716C] tabular-nums">
                10 min TTL
              </span>
            </div>

            <div className="mt-4 space-y-3">
              {scenario.cartItems.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#1C1917]">
                      {item.qty}× {item.name}
                    </p>
                    <p className="text-xs text-[#78716C]">
                      {item.restaurant} · {item.meta}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-[#1C1917] tabular-nums">
                    {formatINR(item.price * item.qty)}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-5 space-y-2 border-t border-[#E8E0D5] pt-4 text-xs text-[#57534E]">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatINR(scenario.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Delivery fee</span>
                <span className="tabular-nums">
                  {scenario.deliveryFee === 0 ? '₹0 (₹600+)' : formatINR(scenario.deliveryFee)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#E8E0D5] pt-2 text-sm font-semibold text-[#1C1917]">
                <span>Total</span>
                <span className="tabular-nums">{formatINR(scenario.total)}</span>
              </div>
            </div>
          </div>

          <div className="mt-5">
            {scenario.requiresBudgetEscalation && (
              <div className="mb-3 flex items-start gap-2 rounded-xl border border-[#B45309]/25 bg-[#FEF3C7] px-3 py-2 text-xs text-[#92400E]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Exceeds ₹2,000 guardrail — explicit budget override confirmation required.
                </span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#D6CBB9] bg-white px-3.5 py-2.5 text-xs font-medium text-[#57534E]">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-[#1F6E52]" aria-hidden="true" />
                Awaiting explicit confirmation
              </span>
              <span className="font-mono text-[11px] text-[#78716C]">preview_order</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
