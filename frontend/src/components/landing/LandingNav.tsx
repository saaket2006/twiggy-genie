import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, Sparkles, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const SECTION_LINKS = [
  { href: '#home', label: 'Home' },
  { href: '#how-it-works', label: 'How It Works' },
  { href: '#features', label: 'Features' },
  { href: '#mcp-integration', label: 'MCP Integration' },
];

export function LandingNav() {
  const { isAuthenticated } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[#E8E0D5]/90 bg-[#FAF7F2]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <a
          href="#home"
          className="inline-flex items-center gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E28]"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D94E28] text-white">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="font-display text-lg font-semibold tracking-tight text-[#1C1917]">
            Twiggy <span className="text-[#D94E28]">Genie</span>
          </span>
        </a>

        <nav
          aria-label="Landing page navigation"
          className="hidden items-center gap-1 md:flex"
        >
          {SECTION_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-[#57534E] transition-colors hover:bg-[#F4EFE7] hover:text-[#1C1917] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E28]"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          {isAuthenticated ? (
            <Link
              to="/dashboard"
              className="inline-flex items-center justify-center rounded-xl bg-[#D94E28] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#BF3F1D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E28]"
            >
              Open Dashboard
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-lg px-3 py-2 text-sm font-medium text-[#57534E] transition-colors hover:text-[#1C1917] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E28]"
              >
                Sign In
              </Link>
              <Link
                to="/signup"
                className="inline-flex items-center justify-center rounded-xl bg-[#D94E28] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#BF3F1D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E28]"
              >
                Get Started
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((open) => !open)}
          aria-expanded={mobileOpen}
          aria-controls="landing-mobile-menu"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E8E0D5] bg-white text-[#1C1917] transition-colors hover:bg-[#F4EFE7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E28] md:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div
          id="landing-mobile-menu"
          className="border-t border-[#E8E0D5] bg-[#FAF7F2] px-4 pb-5 pt-3 md:hidden"
        >
          <nav aria-label="Mobile landing navigation" className="flex flex-col gap-1">
            {SECTION_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-medium text-[#1C1917] transition-colors hover:bg-[#F4EFE7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E28]"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="mt-4 flex flex-col gap-2 border-t border-[#E8E0D5] pt-4">
            {isAuthenticated ? (
              <Link
                to="/dashboard"
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center justify-center rounded-xl bg-[#D94E28] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#BF3F1D]"
              >
                Open Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex items-center justify-center rounded-xl border border-[#E8E0D5] bg-white px-4 py-2.5 text-sm font-semibold text-[#1C1917] transition-colors hover:bg-[#F4EFE7]"
                >
                  Sign In
                </Link>
                <Link
                  to="/signup"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex items-center justify-center rounded-xl bg-[#D94E28] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#BF3F1D]"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
