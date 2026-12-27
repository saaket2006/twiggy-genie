export function formatINR(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return '₹0';
  }
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatPriceBand(band: number | null | undefined): string {
  const safe = Math.min(4, Math.max(1, Math.round(band || 1)));
  return '₹'.repeat(safe);
}

export function formatEta(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || Number.isNaN(minutes)) {
    return '-';
  }
  const rounded = Math.round(minutes);
  if (rounded > 180) {
    const hours = Math.round(rounded / 60);
    return `Cross-city (~${hours}h)`;
  }
  return `${rounded} min`;
}

export function formatTimeRemaining(expiresAt: string | null | undefined, nowMs = Date.now()): string {
  if (!expiresAt) return '-';
  const target = new Date(expiresAt).getTime();
  if (Number.isNaN(target)) return '-';
  const diffSec = Math.max(0, Math.floor((target - nowMs) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function isExpired(expiresAt: string | null | undefined, nowMs = Date.now()): boolean {
  if (!expiresAt) return false;
  const target = new Date(expiresAt).getTime();
  if (Number.isNaN(target)) return false;
  return target <= nowMs;
}

export function maskToken(token: string | null | undefined): string {
  if (!token) return '';
  if (token.length <= 16) return '••••••••';
  return `${token.slice(0, 8)}••••••••••••${token.slice(-6)}`;
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function spiceLabel(level: number): string {
  if (level <= 0) return 'No heat';
  if (level === 1) return 'Mild';
  if (level === 2) return 'Gentle';
  if (level === 3) return 'Medium';
  if (level === 4) return 'Spicy';
  return 'Fiery';
}
