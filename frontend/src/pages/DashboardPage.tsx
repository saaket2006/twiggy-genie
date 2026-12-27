import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { CITIES, CUISINE_SUGGESTIONS } from '../lib/constants';
import { useAuth } from '../context/AuthContext';
import { RestaurantCard } from '../components/RestaurantCard';
import { MenuDrawer } from '../components/MenuDrawer';
import { GenieChatPanel } from '../components/GenieChatPanel';
import { RestaurantGridSkeleton } from '../components/Skeletons';
import { ErrorBanner } from '../components/ErrorBanner';
import type { Restaurant } from '../types/api';

export function DashboardPage() {
  const { user } = useAuth();

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [city, setCity] = useState<string>(user?.city || 'Bengaluru');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [cuisine, setCuisine] = useState<string>('');
  const [openOnly, setOpenOnly] = useState(false);
  const [minRating, setMinRating] = useState<string>('');
  const [maxPriceBand, setMaxPriceBand] = useState<string>('');
  const [maxEta, setMaxEta] = useState<string>('');

  const [selectedRestaurant, setSelectedRestaurant] = useState<Restaurant | null>(null);
  const [genieOpen, setGenieOpen] = useState(false);

  const reqSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(id);
  }, [search]);

  useEffect(() => {
    if (user?.city) {
      setCity(user.city);
    }
  }, [user?.city]);

  useEffect(() => {
    if (!genieOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGenieOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [genieOpen]);

  const fetchRestaurants = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++reqSeqRef.current;

    setLoading(true);
    setError(null);
    try {
      const list = await api.listRestaurants(
        {
          city: city || undefined,
          cuisine: cuisine || undefined,
          query: debouncedSearch || undefined,
          open_only: openOnly || undefined,
          min_rating: minRating ? Number(minRating) : undefined,
          max_price_band: maxPriceBand ? Number(maxPriceBand) : undefined,
          max_eta_minutes: maxEta ? Number(maxEta) : undefined,
        },
        controller.signal
      );
      if (seq !== reqSeqRef.current) return;
      setRestaurants(list);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError' || seq !== reqSeqRef.current) return;
      setError(err instanceof Error ? err.message : 'Could not load restaurants.');
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
      }
    }
  }, [city, cuisine, debouncedSearch, openOnly, minRating, maxPriceBand, maxEta]);

  useEffect(() => {
    fetchRestaurants();
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchRestaurants]);

  const availableCuisines = useMemo(() => {
    const set = new Set<string>(CUISINE_SUGGESTIONS);
    restaurants.forEach((r) => {
      if (r.cuisine) set.add(r.cuisine);
    });
    return Array.from(set).sort();
  }, [restaurants]);

  const defaultCity = user?.city || '';
  const hasActiveFilters = Boolean(
    city !== defaultCity || cuisine || debouncedSearch || openOnly || minRating || maxPriceBand || maxEta
  );

  function clearFilters() {
    setCity(defaultCity);
    setSearch('');
    setDebouncedSearch('');
    setCuisine('');
    setOpenOnly(false);
    setMinRating('');
    setMaxPriceBand('');
    setMaxEta('');
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Hero Discovery Header */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-[#E8E0D5] bg-gradient-to-br from-white via-[#FAF7F2] to-[#FDF0EB] p-6 shadow-warm sm:flex-row sm:items-end sm:p-8">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#D94E28]/20 bg-white px-3 py-1 text-[11px] font-semibold text-[#D94E28]">
            <MapPin className="h-3 w-3" />
            Delivering in {city || 'All cities'}
          </div>
          <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-[#1C1917] sm:text-4xl">
            Good food, honestly filtered.
          </h1>
          <p className="mt-1.5 max-w-xl text-sm text-[#57534E]">
            Browse kitchens across India tailored to your{' '}
            <span className="font-semibold text-[#1F6E52]">{user?.diet || 'veg'}</span> preference
            {user?.allergens?.length ? (
              <>
                {' '}
                with <span className="font-semibold text-[#991B1B]">{user.allergens.join(', ')}</span> blocked
              </>
            ) : null}
            .
          </p>
        </div>

        <button
          type="button"
          onClick={() => setGenieOpen(true)}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#D94E28] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#BF3F1D]"
        >
          <Sparkles className="h-4 w-4" />
          Ask Genie
        </button>
      </div>

      {/* Search & Filter Bar */}
      <div className="mt-6 space-y-3">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search restaurants or cuisines…"
              className="w-full rounded-2xl border border-[#E8E0D5] bg-white py-2.5 pl-10 pr-9 text-sm text-[#1C1917] placeholder:text-[#78716C] focus:border-[#D94E28] focus:outline-none focus:ring-2 focus:ring-[#D94E28]/15"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#1C1917]"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="rounded-xl border border-[#E8E0D5] bg-white px-3 py-2.5 text-xs font-semibold text-[#1C1917] focus:border-[#D94E28] focus:outline-none"
              aria-label="City filter"
            >
              <option value="">All cities</option>
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={maxPriceBand}
              onChange={(e) => setMaxPriceBand(e.target.value)}
              className="rounded-xl border border-[#E8E0D5] bg-white px-3 py-2.5 text-xs font-medium text-[#57534E] focus:border-[#D94E28] focus:outline-none"
              aria-label="Max price band"
            >
              <option value="">Any price</option>
              <option value="1">₹ Budget</option>
              <option value="2">≤ ₹₹ Moderate</option>
              <option value="3">≤ ₹₹₹ Premium</option>
              <option value="4">≤ ₹₹₹₹ Fine</option>
            </select>

            <select
              value={minRating}
              onChange={(e) => setMinRating(e.target.value)}
              className="rounded-xl border border-[#E8E0D5] bg-white px-3 py-2.5 text-xs font-medium text-[#57534E] focus:border-[#D94E28] focus:outline-none"
              aria-label="Minimum rating"
            >
              <option value="">Any rating</option>
              <option value="4.5">4.5+ ★</option>
              <option value="4.0">4.0+ ★</option>
              <option value="3.5">3.5+ ★</option>
            </select>

            <select
              value={maxEta}
              onChange={(e) => setMaxEta(e.target.value)}
              className="rounded-xl border border-[#E8E0D5] bg-white px-3 py-2.5 text-xs font-medium text-[#57534E] focus:border-[#D94E28] focus:outline-none"
              aria-label="Maximum delivery ETA"
            >
              <option value="">Any ETA</option>
              <option value="25">≤ 25 min</option>
              <option value="35">≤ 35 min</option>
              <option value="45">≤ 45 min</option>
            </select>

            <button
              type="button"
              onClick={() => setOpenOnly((v) => !v)}
              className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                openOnly
                  ? 'border-[#1F6E52] bg-[#1F6E52] text-white'
                  : 'border-[#E8E0D5] bg-white text-[#57534E] hover:border-[#1F6E52]/50'
              }`}
            >
              Open only
            </button>
          </div>
        </div>

        {/* Cuisine chips */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#78716C]" />
          <button
            type="button"
            onClick={() => setCuisine('')}
            className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition ${
              !cuisine
                ? 'border-[#1C1917] bg-[#1C1917] text-white'
                : 'border-[#E8E0D5] bg-white text-[#57534E] hover:border-[#D6CBB9]'
            }`}
          >
            All cuisines
          </button>
          {availableCuisines.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCuisine((prev) => (prev === c ? '' : c))}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition ${
                cuisine === c
                  ? 'border-[#D94E28] bg-[#FDF0EB] text-[#D94E28]'
                  : 'border-[#E8E0D5] bg-white text-[#57534E] hover:border-[#D6CBB9]'
              }`}
            >
              {c}
            </button>
          ))}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold text-[#D94E28] hover:underline"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Results */}
      <div className="mt-6">
        {error && <ErrorBanner message={error} onDismiss={() => setError(null)} className="mb-4" />}

        <div className="mb-3 flex items-center justify-between text-xs text-[#78716C]">
          <span>
            {loading ? 'Loading kitchens…' : `${restaurants.length} kitchens found`}
          </span>
        </div>

        {loading ? (
          <RestaurantGridSkeleton count={6} />
        ) : restaurants.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#D6CBB9] bg-white/70 px-6 py-16 text-center">
            <h2 className="font-display text-xl font-semibold text-[#1C1917]">
              No restaurants match your filters
            </h2>
            <p className="mt-1.5 text-sm text-[#78716C]">
              Try switching cities, clearing the cuisine chip, or asking Genie for ideas.
            </p>
            <div className="mt-5 flex justify-center gap-2">
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-xl border border-[#E8E0D5] bg-white px-4 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#F4EFE7]"
              >
                Clear filters
              </button>
              <button
                type="button"
                onClick={() => setGenieOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#D94E28] px-4 py-2 text-xs font-semibold text-white hover:bg-[#BF3F1D]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Ask Genie
              </button>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {restaurants.map((r) => (
              <RestaurantCard
                key={r.id}
                restaurant={r}
                onSelect={setSelectedRestaurant}
              />
            ))}
          </div>
        )}
      </div>

      {/* Menu Drawer */}
      <MenuDrawer
        restaurant={selectedRestaurant}
        onClose={() => setSelectedRestaurant(null)}
      />

      {/* Quick Genie Side Drawer */}
      {genieOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#1C1917]/35 backdrop-blur-[2px]"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setGenieOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Genie Assistant"
            className="flex h-full w-full max-w-lg flex-col bg-[#FAF7F2] shadow-warm-lg"
          >
            <div className="flex items-center justify-end border-b border-[#E8E0D5] bg-white px-3 py-2">
              <button
                type="button"
                onClick={() => setGenieOpen(false)}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-[#57534E] hover:bg-[#F4EFE7]"
              >
                <X className="h-4 w-4" />
                Close Genie
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <GenieChatPanel compact onClose={() => setGenieOpen(false)} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
