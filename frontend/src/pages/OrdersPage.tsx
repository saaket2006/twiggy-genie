import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Loader2,
  MapPin,
  ReceiptText,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatEta, formatINR, formatRelativeTime } from '../lib/format';
import { useToast } from '../context/ToastContext';
import { OrderStepper } from '../components/OrderStepper';
import { ErrorBanner } from '../components/ErrorBanner';
import type { OrderStatus, OrderSummary } from '../types/api';

const ACTIVE_STATUSES = new Set<OrderStatus>([
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
]);

const CANCELLABLE_STATUSES = new Set<OrderStatus>([
  'PLACED',
  'ACCEPTED',
  'PREPARING',
]);

export function OrdersPage() {
  const toast = useToast();
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setError(null);
    try {
      const list = await api.listOrders();
      setOrders(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load orders.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const refreshOrder = useCallback(async (orderId: string) => {
    setRefreshingId(orderId);
    try {
      const updated = await api.trackOrder(orderId);
      setOrders((prev) =>
        prev.map((o) => ((o.id || o.order_id) === orderId ? { ...o, ...updated } : o))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to refresh order.');
    } finally {
      setRefreshingId(null);
    }
  }, []);

  // Derive a stable serialized key of active order IDs so polling does not reset on every order update
  const activeIdsKey = useMemo(
    () =>
      orders
        .filter((o) => ACTIVE_STATUSES.has(o.status))
        .map((o) => o.id || o.order_id)
        .filter((id): id is string => Boolean(id))
        .sort()
        .join(','),
    [orders]
  );

  const pollAbortRef = useRef<AbortController | null>(null);

  // Auto-poll active orders every 10s
  useEffect(() => {
    if (!activeIdsKey) return;
    const ids = activeIdsKey.split(',');
    let cancelled = false;

    const timer = window.setInterval(async () => {
      pollAbortRef.current?.abort();
      const controller = new AbortController();
      pollAbortRef.current = controller;

      const results = await Promise.allSettled(
        ids.map((id) => api.trackOrder(id, controller.signal))
      );
      if (cancelled || controller.signal.aborted) return;

      const updates = new Map<string, OrderSummary>();
      results.forEach((res, idx) => {
        if (res.status === 'fulfilled') {
          updates.set(ids[idx], res.value);
        }
      });

      if (updates.size > 0) {
        setOrders((prev) =>
          prev.map((o) => {
            const key = o.id || o.order_id || '';
            const updated = updates.get(key);
            return updated ? { ...o, ...updated } : o;
          })
        );
      }
    }, 10000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      pollAbortRef.current?.abort();
    };
  }, [activeIdsKey]);

  async function handleCancel(orderId: string) {
    setError(null);
    setCancellingId(orderId);
    try {
      const updated = await api.cancelOrder(orderId, 'Cancelled by user');
      setOrders((prev) =>
        prev.map((o) => ((o.id || o.order_id) === orderId ? { ...o, ...updated } : o))
      );
      toast.info(`Order ${orderId} cancelled.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel order.');
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#1C1917]">Your Orders</h1>
          <p className="mt-1 text-sm text-[#78716C]">
            Live kitchen status updates automatically for active orders.
          </p>
        </div>
        <button
          type="button"
          onClick={loadOrders}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E0D5] bg-white px-3.5 py-2 text-xs font-semibold text-[#57534E] transition hover:bg-[#F4EFE7]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh all
        </button>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} className="mt-4" />}

      {loading ? (
        <div className="mt-6 space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-3xl border border-[#E8E0D5] bg-white" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-dashed border-[#D6CBB9] bg-white/70 px-6 py-16 text-center">
          <ReceiptText className="mx-auto h-10 w-10 text-[#D6CBB9]" />
          <h2 className="mt-3 font-display text-xl font-semibold text-[#1C1917]">No orders yet</h2>
          <p className="mt-1 text-sm text-[#78716C]">
            Once you preview and confirm a meal, live tracking will appear right here.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <Link
              to="/"
              className="rounded-xl bg-[#D94E28] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#BF3F1D]"
            >
              Browse restaurants
            </Link>
            <Link
              to="/genie"
              className="rounded-xl border border-[#E8E0D5] bg-white px-4 py-2.5 text-xs font-semibold text-[#1C1917] hover:bg-[#F4EFE7]"
            >
              Order with Genie
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          {orders.map((order) => {
            const id = order.id || order.order_id || '';
            const isActive = ACTIVE_STATUSES.has(order.status);
            const canCancel = CANCELLABLE_STATUSES.has(order.status);
            const items = order.items || [];

            return (
              <div
                key={id}
                className="overflow-hidden rounded-3xl border border-[#E8E0D5] bg-white shadow-warm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E8E0D5] bg-[#FAF7F2] px-5 py-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#D94E28]">{id}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          order.status === 'DELIVERED'
                            ? 'bg-[#EAF4EF] text-[#1F6E52]'
                            : order.status === 'CANCELLED'
                            ? 'bg-[#FEE2E2] text-[#991B1B]'
                            : 'bg-[#FDF0EB] text-[#D94E28]'
                        }`}
                      >
                        {order.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <h2 className="mt-1 font-display text-lg font-semibold text-[#1C1917]">
                      {order.restaurant_name || order.restaurant_id}
                    </h2>
                    <p className="mt-0.5 text-xs text-[#78716C]">
                      {formatRelativeTime(order.created_at)}
                      {order.eta_minutes ? ` • ETA ${formatEta(order.eta_minutes)} (simulated)` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-lg font-bold text-[#1C1917]">
                      {formatINR(order.total)}
                    </span>
                    <button
                      type="button"
                      onClick={() => refreshOrder(id)}
                      disabled={refreshingId === id}
                      className="rounded-lg border border-[#E8E0D5] bg-white p-2 text-[#57534E] transition hover:bg-[#F4EFE7]"
                      title="Refresh tracking status"
                      aria-label="Refresh tracking status"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${refreshingId === id ? 'animate-spin' : ''}`}
                      />
                    </button>
                  </div>
                </div>

                <div className="space-y-4 p-5">
                  <OrderStepper status={order.status} />

                  {order.delivery_address && (
                    <p className="flex items-center gap-1.5 text-xs text-[#57534E]">
                      <MapPin className="h-3.5 w-3.5 text-[#D94E28]" />
                      {order.delivery_address}
                    </p>
                  )}

                  {items.length > 0 && (
                    <div className="rounded-2xl border border-[#E8E0D5]/80 bg-[#FAF7F2] px-4 py-3">
                      <ul className="space-y-1.5 text-xs">
                        {items.map((item) => (
                          <li key={item.dish_id} className="flex justify-between gap-2">
                            <span className="text-[#1C1917]">
                              <span className="font-semibold">{item.quantity}×</span> {item.dish_name}
                            </span>
                            <span className="font-medium text-[#57534E]">
                              {formatINR(item.line_total)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {canCancel && (
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {confirmCancelId === id ? (
                        <>
                          <span className="text-xs font-medium text-[#78716C]">Cancel this order?</span>
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(null)}
                            disabled={cancellingId === id}
                            className="rounded-xl border border-[#E8E0D5] bg-white px-3 py-1.5 text-xs font-semibold text-[#57534E] transition hover:bg-[#F4EFE7]"
                          >
                            Keep order
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmCancelId(null);
                              handleCancel(id);
                            }}
                            disabled={cancellingId === id}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#991B1B] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#7F1D1D] disabled:opacity-60"
                          >
                            Confirm cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(id)}
                          disabled={cancellingId === id}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2 text-xs font-semibold text-[#991B1B] transition hover:bg-[#FEE2E2] disabled:opacity-60"
                        >
                        {cancellingId === id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" />
                        )}
                        Cancel Order
                      </button>
                      )}
                    </div>
                  )}

                  {isActive && (
                    <p className="text-[11px] text-[#78716C]">
                      Auto-refreshing every 10 seconds…
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
