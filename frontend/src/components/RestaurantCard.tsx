import { ArrowUpRight, MapPin, Star } from 'lucide-react';
import { EtaBadge, OpenStatusBadge, PriceBandBadge } from './Badges';
import type { Restaurant } from '../types/api';

const CUISINE_ACCENTS = [
  'from-[#FDF0EB] to-[#FAF7F2] text-[#B83B19]',
  'from-[#EAF4EF] to-[#FAF7F2] text-[#1F6E52]',
  'from-[#FEF3C7] to-[#FAF7F2] text-[#92400E]',
  'from-[#F3EFEA] to-[#FAF7F2] text-[#57534E]',
];

function accentFor(cuisine: string): string {
  let hash = 0;
  for (let i = 0; i < cuisine.length; i += 1) {
    hash = (hash * 31 + cuisine.charCodeAt(i)) % CUISINE_ACCENTS.length;
  }
  return CUISINE_ACCENTS[Math.abs(hash) % CUISINE_ACCENTS.length];
}

export function RestaurantCard({
  restaurant,
  onSelect,
}: {
  restaurant: Restaurant;
  onSelect: (restaurant: Restaurant) => void;
}) {
  const accent = accentFor(restaurant.cuisine || '');

  return (
    <button
      type="button"
      onClick={() => onSelect(restaurant)}
      className={`group flex h-full w-full flex-col rounded-2xl border border-[#E8E0D5] bg-white text-left transition-all hover:-translate-y-0.5 hover:border-[#D6CBB9] hover:shadow-warm-lg focus:outline-none focus:ring-2 focus:ring-[#D94E28]/30 ${
        !restaurant.is_open ? 'opacity-80' : ''
      }`}
    >
      <div className={`flex items-center justify-between rounded-t-2xl bg-gradient-to-r px-5 py-3 ${accent}`}>
        <span className="text-xs font-semibold tracking-wide">{restaurant.cuisine}</span>
        <OpenStatusBadge isOpen={restaurant.is_open} />
      </div>

      <div className="flex flex-1 flex-col p-5 pt-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-display text-lg font-semibold leading-snug text-[#1C1917] group-hover:text-[#D94E28] transition-colors">
            {restaurant.name}
          </h3>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#1F6E52] px-2 py-0.5 text-xs font-semibold text-white">
            <Star className="h-3 w-3 fill-current" />
            {Number(restaurant.rating || 0).toFixed(1)}
          </span>
        </div>

        <div className="mt-1.5 flex items-center gap-3 text-xs text-[#78716C]">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3 w-3" />
            {restaurant.city}
          </span>
          <span className="text-[#D6CBB9]">•</span>
          <PriceBandBadge band={restaurant.price_band} />
          <span className="text-[#D6CBB9]">•</span>
          <span>{restaurant.open_hours}</span>
        </div>

        <div className="mt-auto flex items-center justify-between border-t border-[#E8E0D5]/70 pt-3.5 mt-4">
          <EtaBadge minutes={restaurant.eta_minutes} />
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#D94E28]">
            View menu
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </div>
      </div>
    </button>
  );
}
