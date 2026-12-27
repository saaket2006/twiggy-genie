import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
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

  // Sync tab when navigating via URL / browser back & forward
  useEffect(() => {
    setTab(initialTab);
    setError(null);
  }, [initialTab]);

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

  function handleTabChange(nextTab: AuthTab) {
    setError(null);
    setTab(nextTab);
    if (nextTab === 'login') {
      navigate('/login');
    } else if (nextTab === 'signup') {
      navigate('/signup');
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login({ email: loginEmail.trim(), password: loginPassword });
      toast.success('Welcome back!');
      navigate('/dashboard', { replace: true });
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
      navigate('/dashboard', { replace: true });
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
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start demo session.');
    } finally {
      setSubmitting(false);
    }
  }

  const isSignupView = tab === 'signup';
  const showcaseImage = isSignupView
    ? '/images/explore-thali-spread.jpg'
    : '/images/hero-indian-table.jpg';
  const showcaseAlt = isSignupView
    ? 'Regional Indian spread with saffron biryani, flaky Malabar parotta, paneer tikka skewers, and pomegranate chaat'
    : 'Editorial spread featuring golden Mysore Masala Dosa, steamed idlis, sambar, coconut chutney, and terracotta cup of filter coffee';

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF7F2] text-[#1C1917]">
      {/* Shared warm editorial top header */}
      <header className="sticky top-0 z-40 border-b border-[#E8E0D5]/90 bg-[#FAF7F2]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E28]"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D94E28] text-white">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="font-display text-lg font-semibold tracking-tight text-[#1C1917]">
              Twiggy <span className="text-[#D94E28]">Genie</span>
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-[#57534E] transition-colors hover:bg-[#F4EFE7] hover:text-[#1C1917] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E28]"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Back to home</span>
              <span className="sm:hidden">Home</span>
            </Link>

            {tab === 'login' ? (
              <Link
                to="/signup"
                className="hidden items-center justify-center whitespace-nowrap rounded-xl border border-[#D6CBB9] bg-white px-3.5 py-2 text-sm font-semibold text-[#1C1917] transition-colors hover:bg-[#F4EFE7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E28] sm:inline-flex"
              >
                Create account
              </Link>
            ) : (
              <Link
                to="/login"
                className="hidden items-center justify-center whitespace-nowrap rounded-xl border border-[#D6CBB9] bg-white px-3.5 py-2 text-sm font-semibold text-[#1C1917] transition-colors hover:bg-[#F4EFE7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E28] sm:inline-flex"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main split-screen editorial layout */}
      <main className="page-enter mx-auto grid w-full max-w-6xl flex-1 items-center gap-8 px-4 py-8 sm:px-6 sm:py-12 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] lg:gap-12 lg:px-8 lg:py-14">
        {/* Branded food & guardrail panel (below form on mobile) */}
        <section
          aria-label="About Twiggy Genie"
          className="order-2 min-w-0 lg:order-1"
        >
          <div className="overflow-hidden rounded-3xl border border-[#E8E0D5] bg-white shadow-warm">
            <img
              key={showcaseImage}
              src={showcaseImage}
              alt={showcaseAlt}
              className="panel-enter aspect-[4/3] w-full object-cover"
              width={1152}
              height={864}
            />

            <div className="border-t border-[#E8E0D5] bg-[#FAF7F2] p-5 sm:p-6">
              <h1 className="font-display text-2xl font-semibold leading-snug tracking-tight text-[#1C1917] sm:text-3xl">
                {isSignupView
                  ? 'Set your preferences once. Genie honors them everywhere.'
                  : 'Indian food ordering with real dietary guardrails.'}
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-[#57534E]">
                Browse 120 curated kitchens across 6 Indian cities, or tell Genie
                what you crave. Every cart update and order preview runs through
                deterministic safety checks before confirmation.
              </p>

              <ul className="mt-5 space-y-2.5 text-xs text-[#57534E]">
                <li className="flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#1F6E52]" aria-hidden="true" />
                  <span>Veg, Jain, Eggetarian &amp; fail-closed allergen protection</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <UtensilsCrossed className="h-4 w-4 shrink-0 text-[#D94E28]" aria-hidden="true" />
                  <span>Real menus, tiered delivery fees, and confirmation-gated checkout</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Sparkles className="h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
                  <span>Streaming AI chat backed by the exact same 8 MCP tools</span>
                </li>
              </ul>

              <p className="mt-5 border-t border-[#E8E0D5] pt-4 text-xs text-[#78716C]">
                Bengaluru · Mumbai · Delhi · Hyderabad · Chennai · Pune
              </p>
            </div>
          </div>
        </section>

        {/* Authentication form panel (prioritized first on mobile) */}
        <section
          aria-label="Authentication"
          className="order-1 mx-auto w-full max-w-md min-w-0 lg:order-2 lg:mx-0 lg:justify-self-end"
        >
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="mb-5 flex rounded-2xl border border-[#E8E0D5] bg-[#F4EFE7] p-1"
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
                onClick={() => handleTabChange(key)}
                className={`flex-1 rounded-xl py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E28] ${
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
            {error && (
              <ErrorBanner
                message={error}
                onDismiss={() => setError(null)}
                className="mb-4"
              />
            )}

            {tab === 'login' && (
              <form
                key="login"
                onSubmit={handleLogin}
                className="panel-enter space-y-4"
              >
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[#1C1917]">
                    Welcome back
                  </h2>
                  <p className="mt-1 text-xs text-[#78716C]">
                    Sign in to continue ordering with Genie.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="login-email"
                    className="mb-1 block text-xs font-semibold text-[#57534E]"
                  >
                    Email
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#1C1917] transition-colors focus:border-[#D94E28] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="mb-1 block text-xs font-semibold text-[#57534E]"
                  >
                    Password
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#1C1917] transition-colors focus:border-[#D94E28] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28]/20"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#D94E28] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#BF3F1D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E28] disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Sign in
                </button>

                <p className="border-t border-[#E8E0D5] pt-4 text-center text-xs text-[#57534E]">
                  New to Twiggy Genie?{' '}
                  <Link
                    to="/signup"
                    className="font-semibold text-[#D94E28] hover:text-[#BF3F1D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E28]"
                  >
                    Create an account
                  </Link>
                </p>
              </form>
            )}

            {tab === 'signup' && (
              <form
                key="signup"
                onSubmit={handleSignup}
                className="panel-enter space-y-3.5"
              >
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[#1C1917]">
                    Create your profile
                  </h2>
                  <p className="mt-1 text-xs text-[#78716C]">
                    Set your diet and allergens once; Genie enforces them everywhere.
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="signup-name"
                      className="mb-1 block text-xs font-semibold text-[#57534E]"
                    >
                      Full name
                    </label>
                    <input
                      id="signup-name"
                      type="text"
                      autoComplete="name"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Aarav Sharma"
                      className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3 py-2 text-sm transition-colors focus:border-[#D94E28] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28]/20"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="signup-city"
                      className="mb-1 block text-xs font-semibold text-[#57534E]"
                    >
                      City
                    </label>
                    <select
                      id="signup-city"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3 py-2 text-sm transition-colors focus:border-[#D94E28] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28]/20"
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
                  <label
                    htmlFor="signup-email"
                    className="mb-1 block text-xs font-semibold text-[#57534E]"
                  >
                    Email
                  </label>
                  <input
                    id="signup-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="aarav@example.com"
                    className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3 py-2 text-sm transition-colors focus:border-[#D94E28] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28]/20"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="signup-password"
                      className="mb-1 block text-xs font-semibold text-[#57534E]"
                    >
                      Password
                    </label>
                    <input
                      id="signup-password"
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 6 chars"
                      className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3 py-2 text-sm transition-colors focus:border-[#D94E28] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28]/20"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="signup-budget"
                      className="mb-1 block text-xs font-semibold text-[#57534E]"
                    >
                      Default budget (₹)
                    </label>
                    <input
                      id="signup-budget"
                      type="number"
                      min={100}
                      step={50}
                      value={budget}
                      onChange={(e) => setBudget(Number(e.target.value))}
                      className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3 py-2 text-sm tabular-nums transition-colors focus:border-[#D94E28] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28]/20"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="signup-address"
                    className="mb-1 block text-xs font-semibold text-[#57534E]"
                  >
                    Delivery address
                  </label>
                  <input
                    id="signup-address"
                    type="text"
                    autoComplete="street-address"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3 py-2 text-sm transition-colors focus:border-[#D94E28] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28]/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#57534E]">
                    Diet
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {DIET_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setDiet(opt.value)}
                        className={`rounded-xl border px-3 py-2 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F6E52] ${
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
                  <label className="mb-1.5 block text-xs font-semibold text-[#57534E]">
                    Allergens to block
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {COMMON_ALLERGENS.map((alg) => {
                      const active = allergens.includes(alg);
                      return (
                        <button
                          key={alg}
                          type="button"
                          onClick={() => toggleList(allergens, alg, setAllergens)}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C] ${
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
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#D94E28] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#BF3F1D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E28] disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Create account
                </button>

                <p className="border-t border-[#E8E0D5] pt-4 text-center text-xs text-[#57534E]">
                  Already have an account?{' '}
                  <Link
                    to="/login"
                    className="font-semibold text-[#D94E28] hover:text-[#BF3F1D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E28]"
                  >
                    Sign in
                  </Link>
                </p>
              </form>
            )}

            {tab === 'eval' && (
              <form
                key="eval"
                onSubmit={handleEval}
                className="panel-enter space-y-4"
              >
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[#1C1917]">
                    Demo Eval Session
                  </h2>
                  <p className="mt-1 text-xs text-[#78716C]">
                    Instantly mint a fresh test account via{' '}
                    <code className="rounded bg-[#F4EFE7] px-1">
                      POST /api/eval/token
                    </code>
                    .
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="eval-city"
                      className="mb-1 block text-xs font-semibold text-[#57534E]"
                    >
                      City
                    </label>
                    <select
                      id="eval-city"
                      value={evalCity}
                      onChange={(e) => setEvalCity(e.target.value)}
                      className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3 py-2 text-sm transition-colors focus:border-[#D94E28] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28]/20"
                    >
                      {CITIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="eval-budget"
                      className="mb-1 block text-xs font-semibold text-[#57534E]"
                    >
                      Budget (₹)
                    </label>
                    <input
                      id="eval-budget"
                      type="number"
                      min={100}
                      step={50}
                      value={evalBudget}
                      onChange={(e) => setEvalBudget(Number(e.target.value))}
                      className="w-full rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3 py-2 text-sm tabular-nums transition-colors focus:border-[#D94E28] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28]/20"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#57534E]">
                    Diet profile
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {DIET_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setEvalDiet(opt.value)}
                        className={`rounded-xl border px-3 py-2 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F6E52] ${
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
                  <label className="mb-1.5 block text-xs font-semibold text-[#57534E]">
                    Allergens to block
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {COMMON_ALLERGENS.map((alg) => {
                      const active = evalAllergens.includes(alg);
                      return (
                        <button
                          key={alg}
                          type="button"
                          onClick={() =>
                            toggleList(evalAllergens, alg, setEvalAllergens)
                          }
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C] ${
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
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1F6E52] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#165A42] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F6E52] disabled:opacity-60"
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
        </section>
      </main>
    </div>
  );
}
