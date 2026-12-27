import { AlertTriangle, Clock, Flame, Leaf } from 'lucide-react';
import { ALLERGEN_LABELS } from '../lib/constants';
import { formatEta, formatPriceBand, spiceLabel } from '../lib/format';
import type { VegType } from '../types/api';

export function DietBadge({ vegType }: { vegType: VegType | string }) {
  const normalized = (vegType || 'veg').toLowerCase();
  if (normalized === 'veg') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-md border border-[#1F6E52]/25 bg-[#EAF4EF] px-2 py-0.5 text-[11px] font-semibold tracking-wide text-[#1F6E52]"
        title="Vegetarian"
      >
        <span className="inline-block h-2 w-2 rounded-full bg-[#1F6E52]" />
        VEG
      </span>
    );
  }
  if (normalized === 'egg') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-md border border-[#B45309]/25 bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-semibold tracking-wide text-[#B45309]"
        title="Contains egg"
      >
        <span className="inline-block h-2 w-2 rounded-full bg-[#B45309]" />
        EGG
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1 rounded-md border border-[#B91C1C]/25 bg-[#FEE2E2] px-2 py-0.5 text-[11px] font-semibold tracking-wide text-[#B91C1C]"
      title="Non-Vegetarian"
    >
      <span className="inline-block h-2 w-2 rounded-full bg-[#B91C1C]" />
      NON-VEG
    </span>
  );
}

export function JainBadge() {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-md border border-[#1F6E52]/30 bg-[#F0F9F4] px-2 py-0.5 text-[11px] font-semibold tracking-wide text-[#165A42]"
      title="Jain friendly (no onion, garlic, or root vegetables)"
    >
      <Leaf className="h-3 w-3" />
      JAIN
    </span>
  );
}

export function SpiceMeter({ level }: { level: number }) {
  const safe = Math.max(0, Math.min(5, Math.round(level)));
  if (safe === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#78716C]" title="No spice">
        No heat
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#57534E]"
      title={`Spice level ${safe}/5 (${spiceLabel(safe)})`}
      aria-label={`Spice level ${safe} out of 5`}
    >
      {Array.from({ length: 5 }).map((_, i) => (
        <Flame
          key={i}
          className={`h-3 w-3 ${
            i < safe ? 'fill-[#D94E28] text-[#D94E28]' : 'text-[#D6CBB9]'
          }`}
        />
      ))}
    </span>
  );
}

export function AllergenChip({
  allergen,
  highlighted = false,
}: {
  allergen: string;
  highlighted?: boolean;
}) {
  const label = ALLERGEN_LABELS[allergen.toLowerCase()] || allergen;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
        highlighted
          ? 'border-[#FCA5A5] bg-[#FEE2E2] text-[#991B1B]'
          : 'border-[#E8E0D5] bg-[#FAF7F2] text-[#57534E]'
      }`}
    >
      {highlighted && <AlertTriangle className="h-2.5 w-2.5" />}
      {label}
    </span>
  );
}

export function EtaBadge({ minutes }: { minutes?: number | null }) {
  const isCrossCity = typeof minutes === 'number' && !Number.isNaN(minutes) && Math.round(minutes) > 180;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
        isCrossCity ? 'bg-[#FEF3C7] text-[#92400E]' : 'bg-[#F4EFE7] text-[#1C1917]'
      }`}
      title={
        isCrossCity
          ? 'Simulated ETA from your saved delivery address (different city — not live traffic)'
          : 'Simulated ETA based on distance + prep time (not live traffic)'
      }
    >
      <Clock className={`h-3 w-3 ${isCrossCity ? 'text-[#B45309]' : 'text-[#D94E28]'}`} />
      {formatEta(minutes)}
    </span>
  );
}

export function OpenStatusBadge({ isOpen }: { isOpen: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
        isOpen
          ? 'bg-[#EAF4EF] text-[#1F6E52]'
          : 'bg-[#F4EFE7] text-[#78716C]'
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${isOpen ? 'bg-[#1F6E52]' : 'bg-[#A8A29E]'}`}
      />
      {isOpen ? 'Open now' : 'Closed'}
    </span>
  );
}

export function PriceBandBadge({ band }: { band: number }) {
  return (
    <span className="text-xs font-semibold tracking-wider text-[#57534E]">
      {formatPriceBand(band)}
    </span>
  );
}
