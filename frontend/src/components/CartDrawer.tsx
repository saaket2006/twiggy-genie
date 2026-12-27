import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { BUDGET_ESCALATION_THRESHOLD } from '../lib/constants';
import { formatEta, formatINR } from '../lib/format';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { DietBadge } from './Badges';
import { ErrorBanner } from './ErrorBanner';
import { OrderPreviewCard } from './OrderPreviewCard';

export function CartDrawer() {
  const {
    cart,
    cartError,
    clearCartError,
    isDrawerOpen,
    closeDrawer,
    mutating,
    updateItem,
    removeItem,
    clearCart,
    activePreview,
    setActivePreview,
  } = useCart();
  const toast = useToast();
  const navigate = useNavigate();

  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDrawer();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isDrawerOpen, closeDrawer]);

  if (!isDrawerOpen) return null;

  const items = cart?.items || [];
  const restaurantName =
    cart?.restaurant?.name || cart?.restaurant_name || 'Your restaurant';
  const budget = cart?.budget ?? null;
  const total = cart?.total ?? 0;
  const overBudget = budget !== null && budget > 0 && total > budget;
  const needsEscalation =
    Boolean(cart?.requires_budget_escalation) || total > BUDGET_ESCALATION_THRESHOLD;

  async function handleQty(dishId: string, nextQty: number) {
    setError(null);
    try {
      await updateItem(dishId, Math.max(0, nextQty));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update quantity.');
    }
  }

  async function handleRemove(dishId: string) {
    setError(null);
    try {
      await removeItem(dishId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove item.');
    }
  }

  async function handleClear() {
    setError(null);
    try {
      await clearCart();
      toast.info('Cart cleared');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not clear cart.');
    }
  }

  async function handlePreviewOrder() {
    setError(null);
    setPreviewing(true);
    try {
      const preview = await api.previewOrder();
      setActivePreview(preview);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate order preview.');
    } finally {
      setPreviewing(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#1C1917]/35 backdrop-blur-[2px]"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeDrawer();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Shopping cart"
        className="flex h-full w-full max-w-md flex-col bg-[#FAF7F2] shadow-warm-lg"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E8E0D5] bg-white px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FDF0EB] text-[#D94E28]">
              <ShoppingBag className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-[#1C1917]">Your Cart</h2>
              {items.length > 0 && (
                <p className="text-xs text-[#78716C]">{restaurantName}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {items.length > 0 && (
              <button
                type="button"
                onClick={handleClear}
                disabled={mutating}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#78716C] transition hover:bg-[#FEE2E2] hover:text-[#B91C1C]"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={closeDrawer}
              className="rounded-xl border border-[#E8E0D5] p-2 text-[#57534E] transition hover:bg-[#F4EFE7]"
              aria-label="Close cart"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {(error || cartError) && (
            <ErrorBanner
              message={error || cartError || ''}
              onDismiss={() => {
                setError(null);
                clearCartError();
              }}
              className="mb-3"
            />
          )}

          {activePreview ? (
            <div className="space-y-3">
              <OrderPreviewCard
                preview={activePreview}
                onCancel={() => setActivePreview(null)}
                onPlaced={() => {
                  closeDrawer();
                  navigate('/orders');
                }}
              />
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D6CBB9] bg-white/70 px-6 py-16 text-center">
              <ShoppingBag className="h-10 w-10 text-[#D6CBB9]" />
              <h3 className="mt-3 font-display text-lg font-semibold text-[#1C1917]">
                Your cart is empty
              </h3>
              <p className="mt-1 max-w-xs text-xs text-[#78716C]">
                Browse restaurants or ask Genie to build a meal that matches your diet and budget.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((item) => {
                const name = item.dish_name || item.name || item.dish_id;
                const unitPrice = item.unit_price ?? item.price ?? 0;
                return (
                  <div
                    key={item.dish_id}
                    className="rounded-2xl border border-[#E8E0D5] bg-white p-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        {item.veg_type && (
                          <div className="mb-1">
                            <DietBadge vegType={item.veg_type} />
                          </div>
                        )}
                        <h4 className="text-sm font-semibold text-[#1C1917]">{name}</h4>
                        <p className="mt-0.5 text-xs text-[#78716C]">
                          {formatINR(unitPrice)} each
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemove(item.dish_id)}
                        disabled={mutating}
                        className="rounded-lg p-1.5 text-[#78716C] transition hover:bg-[#FEE2E2] hover:text-[#B91C1C]"
                        aria-label={`Remove ${name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-3 flex items-center justify-between">
                      <div className="inline-flex items-center rounded-xl border border-[#E8E0D5] bg-[#FAF7F2]">
                        <button
                          type="button"
                          onClick={() => handleQty(item.dish_id, item.quantity - 1)}
                          disabled={mutating}
                          className="p-1.5 text-[#57534E] transition hover:text-[#1C1917]"
                          aria-label={`Decrease quantity of ${name}`}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[2rem] text-center text-xs font-semibold text-[#1C1917]">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleQty(item.dish_id, item.quantity + 1)}
                          disabled={mutating}
                          className="p-1.5 text-[#57534E] transition hover:text-[#1C1917]"
                          aria-label={`Increase quantity of ${name}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <span className="text-sm font-bold text-[#1C1917]">
                        {formatINR(item.line_total)}
                      </span>
                    </div>
                  </div>
                );
              })}

              {(overBudget || needsEscalation) && (
                <div className="flex items-start gap-2 rounded-xl border border-[#FCD34D] bg-[#FEF3C7] px-3.5 py-2.5 text-xs text-[#92400E]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
                  <div>
                    {needsEscalation ? (
                      <p className="font-semibold">
                        Above {formatINR(BUDGET_ESCALATION_THRESHOLD)}: explicit confirmation checkbox will be required at checkout.
                      </p>
                    ) : (
                      <p>
                        Over your default budget of {formatINR(budget)} by{' '}
                        {formatINR(total - (budget || 0))}.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && !activePreview && (
          <div className="border-t border-[#E8E0D5] bg-white px-5 py-4">
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-[#57534E]">
                <span>Subtotal</span>
                <span>{formatINR(cart?.subtotal)}</span>
              </div>
              <div className="flex justify-between text-[#57534E]">
                <span>Delivery fee</span>
                <span>
                  {(cart?.delivery_fee ?? 0) === 0 ? 'Free' : formatINR(cart?.delivery_fee)}
                </span>
              </div>
              {cart?.eta_minutes !== undefined && cart?.eta_minutes !== null && (
                <div className="flex justify-between text-[#57534E]">
                  <span>Estimated delivery</span>
                  <span>{formatEta(cart.eta_minutes)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#E8E0D5] pt-2 text-base font-bold text-[#1C1917]">
                <span>Total</span>
                <span>{formatINR(total)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handlePreviewOrder}
              disabled={previewing || mutating}
              className="mt-3.5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#D94E28] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#BF3F1D] disabled:opacity-60"
            >
              {previewing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Preparing preview…
                </>
              ) : (
                'Preview Order'
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
