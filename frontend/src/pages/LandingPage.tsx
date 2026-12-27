import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  ShieldCheck,
  Sparkles,
  Star,
  Terminal,
  UtensilsCrossed,
} from 'lucide-react';
import { LandingNav } from '../components/landing/LandingNav';
import { GenieDemoCard } from '../components/landing/GenieDemoCard';
import {
  CITY_SHOWCASE,
  CUISINES,
  DATASET_TOTALS,
  HOW_IT_WORKS_STEPS,
  MCP_COMPATIBLE_CLIENTS,
  MCP_TOOLS,
  TRUST_PILLARS,
} from '../data/landingData';
import { useAuth } from '../context/AuthContext';

export function LandingPage() {
  const { isAuthenticated } = useAuth();
  const [selectedCity, setSelectedCity] = useState(CITY_SHOWCASE[0].city);

  const activeCity =
    CITY_SHOWCASE.find((item) => item.city === selectedCity) ?? CITY_SHOWCASE[0];

  const primaryCtaTo = isAuthenticated ? '/dashboard' : '/signup';
  const primaryCtaLabel = isAuthenticated ? 'Open Dashboard' : 'Get Started';

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#1C1917]">
      <LandingNav />

      <main>
        {/* Section B — Hero */}
        <section
          id="home"
          className="relative border-b border-[#E8E0D5] bg-[#FAF7F2]"
        >
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:gap-12 lg:px-8 lg:py-20">
            <div className="min-w-0">
              <h1 className="font-display text-4xl font-semibold leading-[1.08] tracking-tight text-[#1C1917] sm:text-5xl lg:text-[3.5rem]">
                Your Food. Your Way. Powered by Genie.
              </h1>

              <p className="mt-5 max-w-lg text-base leading-relaxed text-[#57534E] sm:text-lg">
                Discover restaurants, build your perfect meal, and place orders
                through natural conversation. Your personal AI food companion is
                ready.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  to={primaryCtaTo}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#D94E28] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#BF3F1D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E28]"
                >
                  {primaryCtaLabel}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <a
                  href="#how-it-works"
                  className="inline-flex items-center justify-center rounded-xl border border-[#D6CBB9] bg-white px-5 py-3 text-sm font-semibold text-[#1C1917] transition-colors hover:bg-[#F4EFE7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E28]"
                >
                  Explore How It Works
                </a>
              </div>

              <dl className="mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-[#E8E0D5] pt-6">
                <div>
                  <dt className="text-xs text-[#78716C]">Cities</dt>
                  <dd className="mt-1 font-display text-2xl font-semibold text-[#1C1917] tabular-nums">
                    {DATASET_TOTALS.cities}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#78716C]">Kitchens</dt>
                  <dd className="mt-1 font-display text-2xl font-semibold text-[#1C1917] tabular-nums">
                    {DATASET_TOTALS.restaurants}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#78716C]">Dishes</dt>
                  <dd className="mt-1 font-display text-2xl font-semibold text-[#1C1917] tabular-nums">
                    {DATASET_TOTALS.dishes.toLocaleString('en-IN')}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Food visual with subtle conversational ordering card */}
            <div className="relative min-w-0">
              <div className="overflow-hidden rounded-3xl border border-[#E8E0D5] bg-[#F4EFE7] shadow-warm-lg">
                <img
                  src="/images/hero-indian-table.jpg"
                  alt="Editorial spread featuring golden Mysore Masala Dosa, steamed idlis, sambar, coconut chutney, and terracotta cup of filter coffee on warm cream stone"
                  className="aspect-[4/3] w-full object-cover"
                  width={1200}
                  height={900}
                  loading="eager"
                />
              </div>

              {/* Subtle conversational preview */}
              <div className="mt-4 rounded-2xl border border-[#E8E0D5] bg-white p-4 shadow-warm sm:mx-6 sm:-mt-16 sm:relative sm:z-10">
                <div className="flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FDF0EB] text-[#D94E28]">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-[#78716C]">
                      “Spicy veg dinner in Bengaluru, no peanuts, under ₹400”
                    </p>
                    <p className="mt-1 text-sm font-semibold text-[#1C1917]">
                      Mysore Masala Dosa · Chaat Hub 1
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#57534E]">
                      <span className="inline-flex items-center gap-1 text-[#1F6E52]">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Veg &amp; nut-free
                      </span>
                      <span className="tabular-nums font-medium text-[#1C1917]">
                        ₹362 total (incl. ₹19 delivery)
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#78716C]">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        Confirms first
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section C — How It Works */}
        <section
          id="how-it-works"
          className="border-b border-[#E8E0D5] bg-white py-16 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="font-display text-3xl font-semibold tracking-tight text-[#1C1917] sm:text-4xl">
                From craving to doorstep, without skipping a check
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[#57534E]">
                Every order moves through a clear four-step flow powered by the
                same deterministic commerce engine.
              </p>
            </div>

            <ol className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
              {HOW_IT_WORKS_STEPS.map((step) => (
                <li
                  key={step.number}
                  className="flex flex-col border-t border-[#E8E0D5] pt-5"
                >
                  <span className="font-display text-2xl font-semibold text-[#D94E28] tabular-nums">
                    {step.number}
                  </span>
                  <h3 className="mt-3 font-display text-xl font-semibold leading-snug text-[#1C1917]">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
                    {step.description}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Section D — Explore Food */}
        <section
          id="features"
          className="border-b border-[#E8E0D5] bg-[#FAF7F2] py-16 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid items-end gap-6 lg:grid-cols-[minmax(0,1fr)_auto]">
              <div className="max-w-2xl">
                <h2 className="font-display text-3xl font-semibold tracking-tight text-[#1C1917] sm:text-4xl">
                  Six Indian cities, 120 curated kitchens
                </h2>
                <p className="mt-3 text-base leading-relaxed text-[#57534E]">
                  Explore real restaurant records across Bengaluru, Mumbai,
                  Delhi, Hyderabad, Chennai, and Pune — spanning 8 cuisines,{' '}
                  <span className="tabular-nums">
                    {DATASET_TOTALS.vegDishes.toLocaleString('en-IN')}
                  </span>{' '}
                  veg dishes, and{' '}
                  <span className="tabular-nums">
                    {DATASET_TOTALS.jainDishes.toLocaleString('en-IN')}
                  </span>{' '}
                  Jain-friendly options.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {CITY_SHOWCASE.map((item) => {
                  const active = item.city === activeCity.city;
                  return (
                    <button
                      key={item.city}
                      type="button"
                      onClick={() => setSelectedCity(item.city)}
                      aria-pressed={active}
                      className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E28] ${
                        active
                          ? 'border-[#1C1917] bg-[#1C1917] text-[#FAF7F2]'
                          : 'border-[#E8E0D5] bg-white text-[#57534E] hover:border-[#D6CBB9] hover:text-[#1C1917]'
                      }`}
                    >
                      {item.city}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-start">
              {/* Editorial spread image */}
              <div className="overflow-hidden rounded-3xl border border-[#E8E0D5] bg-[#F4EFE7] shadow-warm">
                <img
                  src="/images/explore-thali-spread.jpg"
                  alt="Regional Indian spread with saffron biryani, flaky Malabar parotta, paneer tikka skewers, and pomegranate chaat"
                  className="aspect-[16/9] w-full object-cover"
                  width={1280}
                  height={720}
                  loading="lazy"
                />
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E8E0D5] bg-white px-5 py-4">
                  <div className="flex items-center gap-2 text-sm font-medium text-[#1C1917]">
                    <UtensilsCrossed
                      className="h-4 w-4 text-[#D94E28]"
                      aria-hidden="true"
                    />
                    8 cuisines represented in the dataset
                  </div>
                  <span className="text-xs text-[#78716C] tabular-nums">
                    {DATASET_TOTALS.dishes.toLocaleString('en-IN')} indexed dishes
                  </span>
                </div>
              </div>

              {/* Real kitchens for the selected city + cuisines */}
              <div className="space-y-5">
                <div className="rounded-3xl border border-[#E8E0D5] bg-white p-5 sm:p-6">
                  <div className="flex items-center justify-between border-b border-[#E8E0D5] pb-3">
                    <h3 className="inline-flex items-center gap-2 font-display text-xl font-semibold text-[#1C1917]">
                      <MapPin className="h-4 w-4 text-[#D94E28]" aria-hidden="true" />
                      {activeCity.city}
                    </h3>
                    <span className="text-xs font-medium text-[#78716C] tabular-nums">
                      {activeCity.kitchenCount} kitchens in catalog
                    </span>
                  </div>

                  <div className="mt-4 divide-y divide-[#E8E0D5]">
                    {activeCity.featured.map((kitchen) => (
                      <div
                        key={kitchen.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-1 last:pb-1"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#1C1917]">
                            {kitchen.name}
                          </p>
                          <p className="mt-0.5 text-xs text-[#57534E]">
                            {kitchen.cuisine} · {kitchen.priceBand} · ID {kitchen.id}
                          </p>
                        </div>
                        <div className="flex items-center gap-3 text-xs text-[#57534E] tabular-nums">
                          <span className="inline-flex items-center gap-1 font-semibold text-[#1C1917]">
                            <Star
                              className="h-3.5 w-3.5 fill-[#B45309] text-[#B45309]"
                              aria-hidden="true"
                            />
                            {kitchen.rating.toFixed(1)}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[#78716C]">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            {kitchen.openHours}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <p className="mt-4 border-t border-[#E8E0D5] pt-3 text-xs text-[#78716C]">
                    Sample entries from the Twiggy Genie catalog. Sign in to search
                    live menus, filter by diet or allergens, and order.
                  </p>
                </div>

                {/* Cuisine index */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {CUISINES.map((cuisine) => (
                    <div
                      key={cuisine.name}
                      className="rounded-xl border border-[#E8E0D5] bg-white px-3 py-2.5"
                    >
                      <p className="text-xs font-semibold text-[#1C1917]">
                        {cuisine.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#78716C] tabular-nums">
                        {cuisine.count} kitchens
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section E — Meet Genie */}
        <section
          id="meet-genie"
          className="border-b border-[#E8E0D5] bg-white py-16 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="font-display text-3xl font-semibold tracking-tight text-[#1C1917] sm:text-4xl">
                Meet Genie, your safety-first food companion
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[#57534E]">
                Switch between three realistic ordering scenarios to see how
                Genie handles dietary preferences, allergen exclusions, tiered
                delivery fees, and the ₹2,000 confirmation guardrail.
              </p>
            </div>

            <div className="mt-10">
              <GenieDemoCard />
            </div>
          </div>
        </section>

        {/* Section F — MCP Integration */}
        <section
          id="mcp-integration"
          className="border-b border-[#E8E0D5] bg-[#1C1917] py-16 text-[#FAF7F2] sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-10 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-start">
              <div>
                <h2 className="font-display text-3xl font-semibold leading-tight tracking-tight text-[#FAF7F2] sm:text-4xl">
                  Your AI assistants can order from Twiggy too.
                </h2>
                <p className="mt-4 text-base leading-relaxed text-[#D6CBB9]">
                  Twiggy exposes the exact same {DATASET_TOTALS.mcpTools}{' '}
                  ordering tools over the Model Context Protocol (MCP) using
                  Streamable HTTP at <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-sm text-[#FAF7F2]">/mcp/</code>.
                  External assistants authenticate with your Bearer JWT and go
                  through the identical diet, allergen, cart, and confirmation
                  rules.
                </p>

                <div className="mt-8 space-y-3">
                  <p className="text-xs font-semibold text-[#D6CBB9]">
                    Documented MCP client configurations
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {MCP_COMPATIBLE_CLIENTS.map((client) => (
                      <div
                        key={client.name}
                        className="rounded-2xl border border-white/12 bg-white/5 p-4"
                      >
                        <div className="flex items-center gap-2 text-sm font-semibold text-[#FAF7F2]">
                          <Terminal
                            className="h-4 w-4 text-[#F18F73]"
                            aria-hidden="true"
                          />
                          {client.name}
                        </div>
                        <p className="mt-1 font-mono text-[11px] text-[#F18F73]">
                          {client.connection}
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#D6CBB9]">
                          {client.note}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 8 MCP tools table */}
              <div className="rounded-3xl border border-white/12 bg-white/5 p-5 sm:p-6">
                <div className="flex items-center justify-between border-b border-white/12 pb-3.5">
                  <h3 className="font-display text-lg font-semibold text-[#FAF7F2]">
                    All 8 shared MCP tools
                  </h3>
                  <span className="text-xs text-[#D6CBB9]">
                    Bearer JWT · no user_id param
                  </span>
                </div>

                <ul className="mt-3 divide-y divide-white/10">
                  {MCP_TOOLS.map((tool) => (
                    <li
                      key={tool.name}
                      className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                    >
                      <code className="shrink-0 font-mono text-xs font-semibold text-[#F18F73]">
                        {tool.name}
                      </code>
                      <span className="text-xs leading-relaxed text-[#D6CBB9] sm:text-right">
                        {tool.purpose}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Section G — Trust and Safety */}
        <section
          id="trust-safety"
          className="border-b border-[#E8E0D5] bg-[#FAF7F2] py-16 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="font-display text-3xl font-semibold tracking-tight text-[#1C1917] sm:text-4xl">
                Guardrails enforced in code, not just prompts
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[#57534E]">
                Every safety rule lives in the shared commerce service, so both
                Genie and external MCP clients obey the exact same constraints.
              </p>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {TRUST_PILLARS.map((pillar) => (
                <div
                  key={pillar.title}
                  className="rounded-2xl border border-[#E8E0D5] bg-white p-5 sm:p-6"
                >
                  <ShieldCheck
                    className="h-5 w-5 text-[#1F6E52]"
                    aria-hidden="true"
                  />
                  <h3 className="mt-3 font-display text-lg font-semibold text-[#1C1917]">
                    {pillar.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
                    {pillar.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section H — Final CTA */}
        <section className="bg-white py-16 sm:py-20">
          <div className="mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
            <h2 className="font-display text-3xl font-semibold tracking-tight text-[#1C1917] sm:text-4xl">
              Ready to meet Genie?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-[#57534E]">
              Create your profile, save your diet and allergen preferences once,
              and start exploring kitchens across six Indian cities.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                to={primaryCtaTo}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#D94E28] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#BF3F1D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E28]"
              >
                {primaryCtaLabel}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              {!isAuthenticated && (
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center rounded-xl border border-[#D6CBB9] bg-[#FAF7F2] px-6 py-3 text-sm font-semibold text-[#1C1917] transition-colors hover:bg-[#F4EFE7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E28]"
                >
                  Sign In
                </Link>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#E8E0D5] bg-[#FAF7F2] py-10">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#D94E28] text-white">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="font-display text-base font-semibold text-[#1C1917]">
                Twiggy <span className="text-[#D94E28]">Genie</span>
              </p>
              <p className="text-xs text-[#78716C]">
                © {new Date().getFullYear()} Twiggy Genie | Saaket Baldawa. All rights reserved.
              </p>
            </div>
          </div>

          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#57534E]"
          >
            <a href="#home" className="hover:text-[#1C1917]">
              Home
            </a>
            <a href="#how-it-works" className="hover:text-[#1C1917]">
              How It Works
            </a>
            <a href="#features" className="hover:text-[#1C1917]">
              Features
            </a>
            <a href="#mcp-integration" className="hover:text-[#1C1917]">
              MCP Integration
            </a>
            <Link to="/login" className="hover:text-[#1C1917]">
              Sign In
            </Link>
            <Link to="/signup" className="hover:text-[#1C1917]">
              Get Started
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
