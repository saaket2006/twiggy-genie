import { Check, XCircle } from 'lucide-react';
import { ORDER_STEPS } from '../lib/constants';
import type { OrderStatus } from '../types/api';

export function OrderStepper({ status }: { status: OrderStatus }) {
  if (status === 'CANCELLED') {
    return (
      <div className="flex items-center gap-2.5 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-[#991B1B]">
        <XCircle className="h-4 w-4 shrink-0" />
        This order was cancelled.
      </div>
    );
  }

  const currentIdx = ORDER_STEPS.findIndex((s) => s.status === status);

  return (
    <div className="w-full overflow-x-auto pb-1">
      <div className="flex min-w-[440px] items-start justify-between gap-2">
        {ORDER_STEPS.map((step, idx) => {
          const done = currentIdx >= idx;
          const active = currentIdx === idx;
          const isLast = idx === ORDER_STEPS.length - 1;
          return (
            <div key={step.status} className="relative flex flex-1 flex-col items-center text-center">
              {!isLast && (
                <div
                  className={`absolute left-1/2 top-3.5 h-0.5 w-full ${
                    currentIdx > idx ? 'bg-[#1F6E52]' : 'bg-[#E8E0D5]'
                  }`}
                />
              )}
              <div
                className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-bold transition ${
                  active
                    ? 'border-[#D94E28] bg-[#D94E28] text-white ring-4 ring-[#FDF0EB]'
                    : done
                    ? 'border-[#1F6E52] bg-[#1F6E52] text-white'
                    : 'border-[#D6CBB9] bg-white text-[#78716C]'
                }`}
              >
                {done && !active ? <Check className="h-3.5 w-3.5" /> : idx + 1}
              </div>
              <span
                className={`mt-2 text-xs font-semibold ${
                  active ? 'text-[#D94E28]' : done ? 'text-[#1C1917]' : 'text-[#78716C]'
                }`}
              >
                {step.label}
              </span>
              <span className="mt-0.5 text-[10px] text-[#78716C]">{step.hint}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
