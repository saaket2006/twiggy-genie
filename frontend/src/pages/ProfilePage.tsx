import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  Save,
  Terminal,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { API_BASE } from '../lib/api';
import {
  ALLERGEN_LABELS,
  CITIES,
  COMMON_ALLERGENS,
  DIET_OPTIONS,
} from '../lib/constants';
import { maskToken } from '../lib/format';
import { ErrorBanner } from '../components/ErrorBanner';
import type { DietType } from '../types/api';

export function ProfilePage() {
  const { user, token, updateProfile, logout } = useAuth();
  const toast = useToast();

  const [name, setName] = useState(user?.name || '');
  const [city, setCity] = useState(user?.city || 'Bengaluru');
  const [address, setAddress] = useState(user?.delivery_address || '');
  const [diet, setDiet] = useState<DietType>(user?.diet || 'veg');
  const [allergens, setAllergens] = useState<string[]>(user?.allergens || []);
  const [budget, setBudget] = useState<number>(user?.default_budget || 500);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showToken, setShowToken] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name || '');
    setCity(user.city || 'Bengaluru');
    setAddress(user.delivery_address || '');
    setDiet(user.diet || 'veg');
    setAllergens(user.allergens || []);
    setBudget(user.default_budget || 500);
  }, [user]);

  const mcpUrl = `${API_BASE || window.location.origin}/mcp/`;

  function toggleAllergen(alg: string) {
    setAllergens((prev) =>
      prev.includes(alg) ? prev.filter((item) => item !== alg) : [...prev, alg]
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await updateProfile({
        name: name.trim(),
        city,
        delivery_address: address.trim(),
        diet,
        allergens,
        default_budget: Number(budget) || 500,
      });
      toast.success('Profile preferences updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  }

  async function copyText(text: string, type: 'url' | 'token') {
    try {
      await navigator.clipboard.writeText(text);
      if (type === 'url') {
        setCopiedUrl(true);
        window.setTimeout(() => setCopiedUrl(false), 2000);
      } else {
        setCopiedToken(true);
        window.setTimeout(() => setCopiedToken(false), 2000);
      }
      toast.success(type === 'url' ? 'MCP URL copied' : 'Bearer token copied');
    } catch {
      toast.error('Clipboard access denied.');
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#1C1917]">
            Profile &amp; Safety Preferences
          </h1>
          <p className="mt-1 text-sm text-[#78716C]">
            Changes apply immediately across browsing, cart validation, Genie AI, and MCP tools.
          </p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E0D5] bg-white px-3.5 py-2 text-xs font-semibold text-[#57534E] transition hover:bg-[#FEE2E2] hover:text-[#991B1B]"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>

      <form
        onSubmit={handleSave}
        className="space-y-5 rounded-3xl border border-[#E8E0D5] bg-white p-6 shadow-warm"
      >
        {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="profile-name" className="mb-1 block text-xs font-semibold text-[#57534E]">Full name</label>
            <input
              id="profile-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3.5 py-2.5 text-sm focus:border-[#D94E28] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="profile-email" className="mb-1 block text-xs font-semibold text-[#57534E]">Email</label>
            <input
              id="profile-email"
              type="email"
              disabled
              value={user?.email || ''}
              className="w-full cursor-not-allowed rounded-xl border border-[#E8E0D5] bg-[#F4EFE7] px-3.5 py-2.5 text-sm text-[#78716C]"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="profile-city" className="mb-1 block text-xs font-semibold text-[#57534E]">City</label>
            <select
              id="profile-city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3.5 py-2.5 text-sm focus:border-[#D94E28] focus:bg-white focus:outline-none"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="profile-budget" className="mb-1 block text-xs font-semibold text-[#57534E]">
              Default budget (₹)
            </label>
            <input
              id="profile-budget"
              type="number"
              min={100}
              step={50}
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
              className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3.5 py-2.5 text-sm focus:border-[#D94E28] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="profile-address" className="mb-1 block text-xs font-semibold text-[#57534E]">
            Delivery address
          </label>
          <input
            id="profile-address"
            type="text"
            required
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3.5 py-2.5 text-sm focus:border-[#D94E28] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-2 block text-xs font-semibold text-[#57534E]">
            Dietary preference
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            {DIET_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDiet(opt.value)}
                className={`rounded-2xl border p-3 text-left transition ${
                  diet === opt.value
                    ? 'border-[#1F6E52] bg-[#EAF4EF] text-[#14533C]'
                    : 'border-[#E8E0D5] bg-[#FAF7F2] text-[#57534E] hover:border-[#D6CBB9]'
                }`}
              >
                <div className="text-sm font-semibold">{opt.label}</div>
                <div className="mt-0.5 text-[11px] opacity-80">{opt.description}</div>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-2 block text-xs font-semibold text-[#57534E]">
            Allergens strictly blocked
          </label>
          <div className="flex flex-wrap gap-2">
            {COMMON_ALLERGENS.map((alg) => {
              const active = allergens.includes(alg);
              return (
                <button
                  key={alg}
                  type="button"
                  onClick={() => toggleAllergen(alg)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'border-[#B91C1C]/40 bg-[#FEE2E2] text-[#991B1B]'
                      : 'border-[#E8E0D5] bg-white text-[#57534E] hover:border-[#D6CBB9]'
                  }`}
                >
                  {active && <Check className="h-3.5 w-3.5" />}
                  {ALLERGEN_LABELS[alg] || alg}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end border-t border-[#E8E0D5] pt-4">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#D94E28] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#BF3F1D] disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save preferences
          </button>
        </div>
      </form>

      {/* External MCP Client snippet */}
      <section className="rounded-3xl border border-[#E8E0D5] bg-white p-6 shadow-warm">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F4EFE7] text-[#1C1917]">
            <Terminal className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1C1917]">
              Connect External MCP Client
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#78716C]">
              Use Twiggy Genie&apos;s Streamable HTTP MCP endpoint from Claude Desktop, Cursor, or MCP Inspector with your bearer token.
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
              MCP Endpoint URL
            </label>
            <div className="flex items-center gap-2">
              <code className="flex-1 overflow-x-auto rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3 py-2 font-mono text-xs text-[#1C1917]">
                {mcpUrl}
              </code>
              <button
                type="button"
                onClick={() => copyText(mcpUrl, 'url')}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#E8E0D5] bg-white px-3 py-2 text-xs font-semibold text-[#57534E] transition hover:bg-[#F4EFE7]"
              >
                {copiedUrl ? <Check className="h-3.5 w-3.5 text-[#1F6E52]" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedUrl ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
              Bearer Token
            </label>
            <div className="flex items-center gap-2">
              <code className="flex-1 overflow-x-auto rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3 py-2 font-mono text-xs text-[#1C1917]">
                {showToken ? token : maskToken(token)}
              </code>
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                className="inline-flex shrink-0 items-center justify-center rounded-xl border border-[#E8E0D5] bg-white p-2 text-[#57534E] transition hover:bg-[#F4EFE7]"
                aria-label={showToken ? 'Hide token' : 'Reveal token'}
              >
                {showToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => token && copyText(token, 'token')}
                disabled={!token}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#E8E0D5] bg-white px-3 py-2 text-xs font-semibold text-[#57534E] transition hover:bg-[#F4EFE7] disabled:opacity-50"
              >
                {copiedToken ? <Check className="h-3.5 w-3.5 text-[#1F6E52]" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedToken ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
