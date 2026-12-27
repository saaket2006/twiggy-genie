import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  MapPin,
  ReceiptText,
  ShoppingBag,
  Sparkles,
  UserCircle2,
  UtensilsCrossed,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { CartDrawer } from './CartDrawer';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Discover', icon: UtensilsCrossed, end: true },
  { to: '/genie', label: 'Genie AI', icon: Sparkles, end: false },
  { to: '/orders', label: 'Orders', icon: ReceiptText, end: false },
  { to: '/profile', label: 'Profile', icon: UserCircle2, end: false },
];

export function Layout() {
  const { user } = useAuth();
  const { itemCount, openDrawer } = useCart();

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF7F2] text-[#1C1917]">
      <header className="sticky top-0 z-40 border-b border-[#E8E0D5] bg-[#FAF7F2]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link to="/dashboard" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D94E28] text-white shadow-sm">
                <Sparkles className="h-5 w-5" />
              </div>
              <div className="leading-tight">
                <span className="font-display text-lg font-bold tracking-tight text-[#1C1917]">
                  Twiggy <span className="text-[#D94E28]">Genie</span>
                </span>
              </div>
            </Link>

            {user?.city && (
              <div className="hidden items-center gap-1.5 rounded-full border border-[#E8E0D5] bg-white px-3 py-1 text-xs font-medium text-[#57534E] lg:flex">
                <MapPin className="h-3.5 w-3.5 text-[#D94E28]" />
                <span>{user.city}</span>
                {user.delivery_address && (
                  <span className="max-w-[160px] truncate text-[#78716C]">
                    • {user.delivery_address}
                  </span>
                )}
              </div>
            )}
          </div>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                    isActive
                      ? 'bg-[#FDF0EB] text-[#D94E28]'
                      : 'text-[#57534E] hover:bg-[#F4EFE7] hover:text-[#1C1917]'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2.5">
            {user?.diet && (
              <span className="hidden rounded-full border border-[#1F6E52]/25 bg-[#EAF4EF] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#1F6E52] sm:inline-flex">
                {user.diet}
              </span>
            )}
            <button
              type="button"
              onClick={openDrawer}
              className="relative inline-flex items-center gap-2 rounded-xl border border-[#E8E0D5] bg-white px-3.5 py-2 text-sm font-semibold text-[#1C1917] transition hover:border-[#D94E28]/50 hover:bg-[#FDF0EB]"
              aria-label={`Open cart (${itemCount} ${itemCount === 1 ? 'item' : 'items'})`}
            >
              <ShoppingBag className="h-4 w-4 text-[#D94E28]" />
              <span className="hidden sm:inline">Cart</span>
              {itemCount > 0 && (
                <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#D94E28] px-1.5 text-[11px] font-bold text-white">
                  {itemCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Nav */}
        <nav
          className="flex items-center justify-around border-t border-[#E8E0D5] bg-white px-2 py-1.5 md:hidden"
          aria-label="Mobile navigation"
        >
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[11px] font-medium ${
                  isActive ? 'text-[#D94E28]' : 'text-[#57534E]'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <CartDrawer />
    </div>
  );
}
