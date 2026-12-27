import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  ShieldCheck,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { BUDGET_ESCALATION_THRESHOLD } from '../lib/constants';
import { formatEta, formatINR, formatTimeRemaining, isExpired } from '../lib/format';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { ErrorBanner } from './ErrorBanner';
import type { OrderPreview, OrderSummary } from '../types/api';

interface OrderPreviewCardProps {
  preview: OrderPreview;
  onPlaced?: (order: OrderSummary) => void;
  onCancel?: () => void;
  compact?: boolean;
}

export function OrderPreviewCard({
  preview,
  onPlaced,
  onCancel,
  compact = false,
}: OrderPreviewCardProps) {
  const { refreshCart, setActivePreview } = useCart();
  const toast = useToast();
  const [now, setNow] = useState(() => Date.now());
  const [overrideChecked, setOverrideChecked] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<OrderSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setOverrideChecked(false);
    setError(null);
    setPlacedOrder(null);
    setNow(Date.now());
  }, [preview.confirmation_id]);

  const expired = isExpired(preview.expires_at, now);

  useEffect(() => {
    if (expired || placedOrder) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [expired, placedOrder, preview.expires_at]);

  const remaining = formatTimeRemaining(preview.expires_at, now);
  const needsEscalation =
    Boolean(preview.requires_budget_escalation) ||
    preview.total > BUDGET_ESCALATION_THRESHOLD;

  const canConfirm = !expired && !placing && (!needsEscalation || overrideChecked);

  async function handleConfirm() {
    if (!canConfirm) return;
    setError(null);
    setPlacing(true);
    try {
      const order = await api.placeOrder(
        preview.confirmation_id,
        needsEscalation ? overrideChecked : false
      );
      setPlacedOrder(order);
      setActivePreview(null);
      await refreshCart();
      toast.success(`Order ${order.id || order.order_id || ''} placed!`);
      onPlaced?.(order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not place order.');
    } finally {
      setPlacing(false);
    }
  }

  if (placedOrder) {
    const orderId = placedOrder.id || placedOrder.order_id || '';
    return (
      <div className="rounded-2xl border border-[#A7D7C5] bg-[#EAF4EF] p-4 shadow-warm">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#1F6E52]" />
          <div className="flex-1">
            <h4 className="font-display text-base font-semibold text-[#14533C]">
              Order placed successfully
            </h4>
            <p className="mt-1 text-xs text-[#165A42]">
              Order <span className="font-mono font-semibold">{orderId}</span> •{' '}
              {formatINR(placedOrder.total)} • ETA {formatEta(placedOrder.eta_minutes)} (simulated)
            </p>
          </div>
        </div>
      </div>
    );
  }

  const restaurantName =
    preview.restaurant?.name || preview.restaurant_name || 'Your restaurant';

  return (
    <div
      className={`overflow-hidden rounded-2xl border bg-white shadow-warm ${
        expired ? 'border-[#D6CBB9] opacity-85' : 'border-[#D94E28]/40'
      }`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#E8E0D5] bg-[#FDF0EB] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#D94E28]" />
          <span className="text-xs font-semibold text-[#1C1917]">
            Order Preview
          </span>
          <span className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[10px] text-[#57534E]">
            {preview.confirmation_id}
          </span>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
            expired
              ? 'bg-[#FEE2E2] text-[#991B1B]'
              : 'bg-white text-[#D94E28]'
          }`}
        >
          <Clock className="h-3 w-3" />
          {expired ? 'Expired' : remaining}
        </span>
      </div>

      <div className={compact ? 'p-3.5' : 'p-4'}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h4 className="font-display text-base font-semibold text-[#1C1917]">
              {restaurantName}
            </h4>
            {preview.delivery_address && (
              <p className="mt-0.5 flex items-center gap-1 text-xs text-[#78716C]">
                <MapPin className="h-3 w-3 shrink-0" />
                {preview.delivery_address}
              </p>
            )}
          </div>
          {preview.eta_minutes !== undefined && preview.eta_minutes !== null && (
            <span className="rounded-full bg-[#F4EFE7] px-2.5 py-0.5 text-xs font-medium text-[#1C1917]">
              ETA {formatEta(preview.eta_minutes)}
            </span>
          )}
        </div>

        <ul className="mt-3 divide-y divide-[#E8E0D5]/70 border-y border-[#E8E0D5]/70">
          {preview.items.map((item) => {
            const label = item.dish_name || item.name || item.dish_id;
            return (
              <li
                key={item.dish_id}
                className="flex items-center justify-between gap-3 py-2 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <span className="font-semibold text-[#1C1917]">{item.quantity}×</span>{' '}
                  <span className="text-[#1C1917]">{label}</span>
                </div>
                <span className="shrink-0 font-medium text-[#57534E]">
                  {formatINR(item.line_total)}
                </span>
              </li>
            );
          })}
        </ul>

        <div className="mt-3 space-y-1 text-xs">
          <div className="flex justify-between text-[#57534E]">
            <span>Subtotal</span>
            <span>{formatINR(preview.subtotal)}</span>
          </div>
          <div className="flex justify-between text-[#57534E]">
            <span>Delivery fee</span>
            <span>{preview.delivery_fee === 0 ? 'Free' : formatINR(preview.delivery_fee)}</span>
          </div>
          <div className="flex justify-between border-t border-[#E8E0D5]/70 pt-1.5 text-sm font-semibold text-[#1C1917]">
            <span>Total</span>
            <span>{formatINR(preview.total)}</span>
          </div>
        </div>

        {needsEscalation && (
          <div className="mt-3 rounded-xl border border-[#FCD34D] bg-[#FEF3C7] p-3">
            <div className="flex items-start gap-2 text-xs text-[#92400E]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
              <div className="flex-1">
                <p className="font-semibold">
                  Budget escalation required (&gt; {formatINR(BUDGET_ESCALATION_THRESHOLD)})
                </p>
                <p className="mt-0.5">
                  This order exceeds the standard safety limit. Confirm explicitly below to place it.
                </p>
              </div>
            </div>
            <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-xs font-medium text-[#78350F]">
              <input
                type="checkbox"
                checked={overrideChecked}
                onChange={(e) => setOverrideChecked(e.target.checked)}
                className="h-4 w-4 rounded border-[#B45309] text-[#D94E28] focus:ring-[#D94E28]"
              />
              I approve placing this order above {formatINR(BUDGET_ESCALATION_THRESHOLD)}.
            </label>
          </div>
        )}

        {preview.budget_warning && !needsEscalation && (
          <div className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-[#FEF3C7]/70 px-2.5 py-1.5 text-[11px] text-[#92400E]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>
              {typeof preview.budget_warning === 'string'
                ? preview.budget_warning
                : `This order exceeds your default budget (${formatINR(preview.budget)}).`}
            </span>
          </div>
        )}

        {error && <ErrorBanner message={error} onDismiss={() => setError(null)} className="mt-3" />}

        <div className="mt-3.5 flex items-center gap-2">
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!canConfirm}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#D94E28] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#BF3F1D] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {placing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Placing order…
              </>
            ) : expired ? (
              'Preview expired'
            ) : (
              'Confirm & Place Order'
            )}
          </button>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={placing}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#E8E0D5] bg-white px-3 py-2.5 text-xs font-medium text-[#57534E] transition hover:bg-[#F4EFE7]"
              aria-label="Cancel preview"
            >
              <X className="h-3.5 w-3.5" />
              Cancel
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
