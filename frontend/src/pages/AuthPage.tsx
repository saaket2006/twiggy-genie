import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  Loader2,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  ALLERGEN_LABELS,
  CITIES,
  COMMON_ALLERGENS,
  DIET_OPTIONS,
} from '../lib/constants';
import { ErrorBanner } from '../components/ErrorBanner';
import type { DietType } from '../types/api';

type AuthTab = 'login' | 'signup' | 'eval';

export function AuthPage({ initialTab = 'login' }: { initialTab?: AuthTab }) {
  const { login, signup, startEvalSession } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<AuthTab>(initialTab);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Signup fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [city, setCity] = useState<string>('Bengaluru');
  const [address, setAddress] = useState('Indiranagar 100 Feet Road');
  const [diet, setDiet] = useState<DietType>('veg');
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState<number>(500);

  // Eval fields
  const [evalCity, setEvalCity] = useState<string>('Bengaluru');
  const [evalDiet, setEvalDiet] = useState<DietType>('veg');
  const [evalAllergens, setEvalAllergens] = useState<string[]>(['peanut']);
  const [evalBudget, setEvalBudget] = useState<number>(600);

  function toggleList(list: string[], value: string, setter: (v: string[]) => void) {
    if (list.includes(value)) {
      setter(list.filter((item) => item !== value));
    } else {
      setter([...list, value]);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login({ email: loginEmail.trim(), password: loginPassword });
      toast.success('Welcome back!');
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await signup({
        name: name.trim(),
        email: email.trim(),
        password,
        city,
        delivery_address: address.trim(),
        diet,
        allergens,
        default_budget: Number(budget) || 500,
      });
      toast.success('Account created! Welcome to Twiggy Genie.');
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign up failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEval(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await startEvalSession({
        city: evalCity,
        diet: evalDiet,
        allergens: evalAllergens,
        budget: Number(evalBudget) || 600,
      });
      toast.success('Demo eval session started!');
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start demo session.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF7F2] lg:flex-row">
      {/* Editorial left panel */}
      <div className="relative flex flex-col justify-between overflow-hidden bg-[#1C1917] p-8 text-[#FAF7F2] lg:w-[44%] lg:p-12">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#D94E28]/20 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-[#1F6E52]/20 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#D94E28] text-white">
            <Sparkles className="h-5 w-5" />
          </div>
          <span className="font-display text-2xl font-bold tracking-tight">
            Twiggy <span className="text-[#F18F73]">Genie</span>
          </span>
        </div>

        <div className="relative z-10 my-10 lg:my-0">
          <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
            Indian food ordering with real dietary guardrails.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-[#D6CBB9]">
            Discover 120 curated kitchens across 6 cities, or tell Genie what you crave. Every cart update and order preview is enforced by deterministic safety checks before a single rupee is spent.
          </p>

          <div className="mt-8 grid gap-3 text-xs text-[#E8E0D5]">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-[#4CB08C]" />
              <span>Strict Veg, Jain, Eggetarian &amp; allergen enforcement</span>
            </div>
            <div className="flex items-center gap-2.5">
              <UtensilsCrossed className="h-4 w-4 text-[#F18F73]" />
              <span>Real menus, live cart totals, and confirmation-gated checkout</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-4 w-4 text-[#FCD34D]" />
              <span>Streaming AI chat backed by the exact same MCP tools</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-[11px] text-[#A8A29E]">
          Bengaluru • Mumbai • Delhi • Hyderabad • Chennai • Pune
        </div>
      </div>

      {/* Form panel */}
      <div className="flex flex-1 items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="mb-6 flex rounded-2xl border border-[#E8E0D5] bg-[#F4EFE7] p-1"
          >
            {(
              [
                ['login', 'Sign in'],
                ['signup', 'Create account'],
                ['eval', 'Demo Eval'],
              ] as Array<[AuthTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => {
                  setTab(key);
                  setError(null);
                }}
                className={`flex-1 rounded-xl py-2 text-xs font-semibold transition ${
                  tab === key
                    ? 'bg-white text-[#1C1917] shadow-sm'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="rounded-3xl border border-[#E8E0D5] bg-white p-6 shadow-warm sm:p-7">
            {error && <ErrorBanner message={error} onDismiss={() => setError(null)} className="mb-4" />}

            {tab === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[#1C1917]">Welcome back</h2>
                  <p className="mt-1 text-xs text-[#78716C]">Sign in to continue ordering with Genie.</p>
                </div>

                <div>
                  <label htmlFor="login-email" className="mb-1 block text-xs font-semibold text-[#57534E]">Email</label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#1C1917] focus:border-[#D94E28] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="login-password" className="mb-1 block text-xs font-semibold text-[#57534E]">Password</label>
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#1C1917] focus:border-[#D94E28] focus:bg-white focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#D94E28] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#BF3F1D] disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Sign in
                </button>
              </form>
            )}

            {tab === 'signup' && (
              <form onSubmit={handleSignup} className="space-y-3.5">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[#1C1917]">Create your profile</h2>
                  <p className="mt-1 text-xs text-[#78716C]">Set your diet and allergens once; Genie enforces them everywhere.</p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="signup-name" className="mb-1 block text-xs font-semibold text-[#57534E]">Full name</label>
                    <input
                      id="signup-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Aarav Sharma"
                      className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3 py-2 text-sm focus:border-[#D94E28] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="signup-city" className="mb-1 block text-xs font-semibold text-[#57534E]">City</label>
                    <select
                      id="signup-city"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3 py-2 text-sm focus:border-[#D94E28] focus:bg-white focus:outline-none"
                    >
                      {CITIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="signup-email" className="mb-1 block text-xs font-semibold text-[#57534E]">Email</label>
                  <input
                    id="signup-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="aarav@example.com"
                    className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3 py-2 text-sm focus:border-[#D94E28] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="signup-password" className="mb-1 block text-xs font-semibold text-[#57534E]">Password</label>
                    <input
                      id="signup-password"
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 6 chars"
                      className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3 py-2 text-sm focus:border-[#D94E28] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="signup-budget" className="mb-1 block text-xs font-semibold text-[#57534E]">Default budget (₹)</label>
                    <input
                      id="signup-budget"
                      type="number"
                      min={100}
                      step={50}
                      value={budget}
                      onChange={(e) => setBudget(Number(e.target.value))}
                      className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3 py-2 text-sm focus:border-[#D94E28] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="signup-address" className="mb-1 block text-xs font-semibold text-[#57534E]">Delivery address</label>
                  <input
                    id="signup-address"
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3 py-2 text-sm focus:border-[#D94E28] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#57534E]">Diet</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {DIET_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setDiet(opt.value)}
                        className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                          diet === opt.value
                            ? 'border-[#1F6E52] bg-[#EAF4EF] font-semibold text-[#14533C]'
                            : 'border-[#E8E0D5] bg-[#FAF7F2] text-[#57534E] hover:border-[#D6CBB9]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#57534E]">Allergens to block</label>
                  <div className="flex flex-wrap gap-1.5">
                    {COMMON_ALLERGENS.map((alg) => {
                      const active = allergens.includes(alg);
                      return (
                        <button
                          key={alg}
                          type="button"
                          onClick={() => toggleList(allergens, alg, setAllergens)}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                            active
                              ? 'border-[#B91C1C]/40 bg-[#FEE2E2] text-[#991B1B]'
                              : 'border-[#E8E0D5] bg-white text-[#57534E] hover:border-[#D6CBB9]'
                          }`}
                        >
                          {active && <Check className="h-3 w-3" />}
                          {ALLERGEN_LABELS[alg] || alg}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#D94E28] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#BF3F1D] disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Create account
                </button>
              </form>
            )}

            {tab === 'eval' && (
              <form onSubmit={handleEval} className="space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[#1C1917]">Demo Eval Session</h2>
                  <p className="mt-1 text-xs text-[#78716C]">
                    Instantly mint a fresh test account via <code className="rounded bg-[#F4EFE7] px-1">POST /api/eval/token</code>.
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="eval-city" className="mb-1 block text-xs font-semibold text-[#57534E]">City</label>
                    <select
                      id="eval-city"
                      value={evalCity}
                      onChange={(e) => setEvalCity(e.target.value)}
                      className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3 py-2 text-sm focus:border-[#D94E28] focus:bg-white focus:outline-none"
                    >
                      {CITIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="eval-budget" className="mb-1 block text-xs font-semibold text-[#57534E]">Budget (₹)</label>
                    <input
                      id="eval-budget"
                      type="number"
                      min={100}
                      step={50}
                      value={evalBudget}
                      onChange={(e) => setEvalBudget(Number(e.target.value))}
                      className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3 py-2 text-sm focus:border-[#D94E28] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#57534E]">Diet profile</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {DIET_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setEvalDiet(opt.value)}
                        className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                          evalDiet === opt.value
                            ? 'border-[#1F6E52] bg-[#EAF4EF] font-semibold text-[#14533C]'
                            : 'border-[#E8E0D5] bg-[#FAF7F2] text-[#57534E] hover:border-[#D6CBB9]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#57534E]">Allergens to block</label>
                  <div className="flex flex-wrap gap-1.5">
                    {COMMON_ALLERGENS.map((alg) => {
                      const active = evalAllergens.includes(alg);
                      return (
                        <button
                          key={alg}
                          type="button"
                          onClick={() => toggleList(evalAllergens, alg, setEvalAllergens)}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                            active
                              ? 'border-[#B91C1C]/40 bg-[#FEE2E2] text-[#991B1B]'
                              : 'border-[#E8E0D5] bg-white text-[#57534E] hover:border-[#D6CBB9]'
                          }`}
                        >
                          {active && <Check className="h-3 w-3" />}
                          {ALLERGEN_LABELS[alg] || alg}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1F6E52] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#165A42] disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  Launch Demo Eval Session
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
