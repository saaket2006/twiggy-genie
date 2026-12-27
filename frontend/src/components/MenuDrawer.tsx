import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Plus,
  ShieldAlert,
  Star,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatINR, formatPriceBand } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import {
  AllergenChip,
  DietBadge,
  EtaBadge,
  JainBadge,
  OpenStatusBadge,
  SpiceMeter,
} from './Badges';
import { ErrorBanner } from './ErrorBanner';
import { MenuListSkeleton } from './Skeletons';
import type { Dish, Restaurant } from '../types/api';

interface MenuDrawerProps {
  restaurant: Restaurant | null;
  onClose: () => void;
}

export function MenuDrawer({ restaurant, onClose }: MenuDrawerProps) {
  const { user } = useAuth();
  const { addItem } = useCart();
  const toast = useToast();

  const [dishes, setDishes] = useState<Dish[]>([]);
  const [filteredOut, setFilteredOut] = useState<Dish[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [cartError, setCartError] = useState<string | null>(null);

  const [vegOnly, setVegOnly] = useState(false);
  const [jainOnly, setJainOnly] = useState(false);
  const [maxSpice, setMaxSpice] = useState<number | ''>('');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [showFilteredOut, setShowFilteredOut] = useState(false);

  const reqSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const fetchMenu = useCallback(async () => {
    if (!restaurant) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++reqSeqRef.current;

    setLoading(true);
    setError(null);
    try {
      const res = await api.getMenu(
        restaurant.id,
        {
          veg_only: vegOnly || undefined,
          jain_only: jainOnly || undefined,
          max_spice: maxSpice === '' ? undefined : maxSpice,
          max_price: maxPrice ? Number(maxPrice) : undefined,
          include_filtered_out: showFilteredOut || undefined,
        },
        controller.signal
      );
      if (seq !== reqSeqRef.current) return;
      const list = Array.isArray(res.items)
        ? res.items
        : Array.isArray(res.dishes)
        ? res.dishes
        : [];
      setDishes(list);
      setFilteredOut(Array.isArray(res.filtered_out) ? res.filtered_out : []);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError' || seq !== reqSeqRef.current) return;
      setError(err instanceof Error ? err.message : 'Failed to load menu.');
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
      }
    }
  }, [restaurant, vegOnly, jainOnly, maxSpice, maxPrice, showFilteredOut]);

  useEffect(() => {
    if (restaurant) {
      setCartError(null);
      fetchMenu();
    }
    return () => {
      abortRef.current?.abort();
    };
  }, [restaurant, fetchMenu]);

  useEffect(() => {
    if (!restaurant) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [restaurant, onClose]);

  if (!restaurant) return null;

  const userAllergens = new Set((user?.allergens || []).map((a) => a.toLowerCase()));

  async function handleAdd(dish: Dish) {
    setCartError(null);
    setAddingId(dish.id);
    try {
      await addItem(dish.id, 1);
      toast.success(`Added ${dish.name} to cart`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not add dish to cart.';
      setCartError(msg);
      toast.error(msg);
    } finally {
      setAddingId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#1C1917]/35 backdrop-blur-[2px]"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${restaurant.name} menu`}
        className="flex h-full w-full max-w-2xl flex-col bg-[#FAF7F2] shadow-warm-lg"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E8E0D5] bg-white px-6 py-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <OpenStatusBadge isOpen={restaurant.is_open} />
              <span className="text-xs font-medium text-[#78716C]">{restaurant.cuisine}</span>
              <span className="text-[#D6CBB9]">•</span>
              <span className="text-xs font-semibold text-[#57534E]">
                {formatPriceBand(restaurant.price_band)}
              </span>
            </div>
            <h2 className="mt-1.5 font-display text-2xl font-semibold text-[#1C1917]">
              {restaurant.name}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-[#57534E]">
              <span className="inline-flex items-center gap-1 font-semibold text-[#1F6E52]">
                <Star className="h-3.5 w-3.5 fill-current" />
                {Number(restaurant.rating || 0).toFixed(1)}
              </span>
              <EtaBadge minutes={restaurant.eta_minutes} />
              <span className="inline-flex items-center gap-1 text-[#78716C]">
                <Clock className="h-3 w-3" />
                {restaurant.open_hours}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#E8E0D5] p-2 text-[#57534E] transition hover:bg-[#F4EFE7] hover:text-[#1C1917]"
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#E8E0D5] bg-[#FAF7F2] px-6 py-3">
          <button
            type="button"
            onClick={() => setVegOnly((v) => !v)}
            className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
              vegOnly
                ? 'border-[#1F6E52] bg-[#1F6E52] text-white'
                : 'border-[#E8E0D5] bg-white text-[#57534E] hover:border-[#1F6E52]/50'
            }`}
          >
            Veg only
          </button>
          <button
            type="button"
            onClick={() => setJainOnly((v) => !v)}
            className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
              jainOnly
                ? 'border-[#1F6E52] bg-[#1F6E52] text-white'
                : 'border-[#E8E0D5] bg-white text-[#57534E] hover:border-[#1F6E52]/50'
            }`}
          >
            Jain only
          </button>
          <select
            value={maxSpice}
            onChange={(e) => setMaxSpice(e.target.value === '' ? '' : Number(e.target.value))}
            className="rounded-full border border-[#E8E0D5] bg-white px-3 py-1 text-xs font-medium text-[#57534E] focus:border-[#D94E28] focus:outline-none"
            aria-label="Max spice level"
          >
            <option value="">Any spice</option>
            <option value="0">No heat (0)</option>
            <option value="1">Mild (≤1)</option>
            <option value="2">Gentle (≤2)</option>
            <option value="3">Medium (≤3)</option>
            <option value="4">Spicy (≤4)</option>
          </select>
          <input
            type="number"
            min={0}
            step={50}
            placeholder="Max ₹"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            className="w-24 rounded-full border border-[#E8E0D5] bg-white px-3 py-1 text-xs text-[#1C1917] placeholder:text-[#78716C] focus:border-[#D94E28] focus:outline-none"
            aria-label="Max price in rupees"
          />
          <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#57534E]">
            <input
              type="checkbox"
              checked={showFilteredOut}
              onChange={(e) => setShowFilteredOut(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-[#D6CBB9] text-[#D94E28] focus:ring-[#D94E28]"
            />
            Show blocked
          </label>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {!restaurant.is_open && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#FCD34D] bg-[#FEF3C7] px-3.5 py-2.5 text-xs font-medium text-[#92400E]">
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#B45309]" />
              This restaurant is currently closed. Ordering is blocked until it reopens.
            </div>
          )}

          {cartError && (
            <ErrorBanner
              message={cartError}
              onDismiss={() => setCartError(null)}
              className="mb-4"
            />
          )}

          {error && <ErrorBanner message={error} className="mb-4" />}

          {loading ? (
            <MenuListSkeleton count={6} />
          ) : dishes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D6CBB9] bg-white/70 px-6 py-12 text-center">
              <p className="font-display text-lg font-semibold text-[#1C1917]">
                No dishes match these filters
              </p>
              <p className="mt-1 text-xs text-[#78716C]">
                Try relaxing the spice, price, or dietary filters to see more options.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {dishes.map((dish) => {
                const allergens = dish.allergens;
                const hasUnknownAllergens =
                  allergens === null || Boolean(dish.allergen_info_missing);
                const matchingAllergens = (allergens || []).filter((a) =>
                  userAllergens.has(a.toLowerCase())
                );
                const blockedReason = dish.blocked_reason || null;
                const isBlocked = dish.allowed === false || Boolean(blockedReason);

                return (
                  <div
                    key={dish.id}
                    className={`rounded-2xl border bg-white p-4 transition ${
                      isBlocked
                        ? 'border-[#E8E0D5] bg-[#FAF7F2]/60 opacity-85'
                        : 'border-[#E8E0D5] hover:border-[#D6CBB9] hover:shadow-warm'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <DietBadge vegType={dish.veg_type} />
                          {dish.jain_friendly && <JainBadge />}
                          <SpiceMeter level={dish.spice_level} />
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#78716C]">
                            <Star className="h-3 w-3 fill-[#D94E28] text-[#D94E28]" />
                            {Number(dish.rating || 0).toFixed(1)}
                          </span>
                          <span className="text-[11px] text-[#78716C]">
                            • {dish.prep_minutes}m prep
                          </span>
                        </div>

                        <h3 className="mt-2 font-display text-base font-semibold text-[#1C1917]">
                          {dish.name}
                        </h3>

                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-[#1C1917]">
                            {formatINR(dish.price)}
                          </span>
                          {hasUnknownAllergens && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#FCD34D] bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-medium text-[#92400E]">
                              <ShieldAlert className="h-3 w-3" />
                              Allergens unknown
                            </span>
                          )}
                          {allergens &&
                            allergens.map((a) => (
                              <AllergenChip
                                key={a}
                                allergen={a}
                                highlighted={matchingAllergens.includes(a)}
                              />
                            ))}
                        </div>

                        {blockedReason && (
                          <p className="mt-1.5 text-[11px] font-medium text-[#991B1B]">
                            Blocked: {blockedReason}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleAdd(dish)}
                        disabled={addingId === dish.id}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                          isBlocked || !restaurant.is_open
                            ? 'border border-[#E8E0D5] bg-[#F4EFE7] text-[#57534E] hover:bg-[#E8E0D5]'
                            : 'bg-[#D94E28] text-white hover:bg-[#BF3F1D]'
                        } disabled:opacity-60`}
                        title="Add to cart (backend enforces safety guardrails)"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {addingId === dish.id ? 'Adding…' : 'Add'}
                      </button>
                    </div>
                  </div>
                );
              })}

              {showFilteredOut && filteredOut.length > 0 && (
                <div className="pt-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#78716C]">
                    Filtered out by your profile ({filteredOut.length})
                  </p>
                  <div className="space-y-2">
                    {filteredOut.map((dish) => (
                      <div
                        key={dish.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[#E8E0D5] bg-[#F4EFE7]/60 px-4 py-3 text-xs text-[#57534E]"
                      >
                        <div>
                          <span className="font-semibold text-[#1C1917]">{dish.name}</span>
                          {dish.blocked_reason && (
                            <p className="mt-0.5 text-[11px] text-[#991B1B]">
                              {dish.blocked_reason}
                            </p>
                          )}
                        </div>
                        <span className="font-medium">{formatINR(dish.price)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
