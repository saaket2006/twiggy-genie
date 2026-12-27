import { render, screen, fireEvent } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';

const mockUseAuth = vi.fn();

vi.mock('../context/AuthContext', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useAuth: () => mockUseAuth(),
}));

vi.mock('../context/CartContext', () => ({
  CartProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useCart: () => ({
    cart: null,
    itemCount: 0,
    loading: false,
    drawerOpen: false,
    openDrawer: vi.fn(),
    closeDrawer: vi.fn(),
    refreshCart: vi.fn(),
    addItem: vi.fn(),
    updateItem: vi.fn(),
    removeItem: vi.fn(),
    clear: vi.fn(),
  }),
}));

const unauthenticatedState = {
  user: null,
  token: null,
  loading: false,
  isAuthenticated: false,
  login: vi.fn(),
  signup: vi.fn(),
  startEvalSession: vi.fn(),
  logout: vi.fn(),
  refreshUser: vi.fn(),
  updateProfile: vi.fn(),
};

const authenticatedState = {
  ...unauthenticatedState,
  token: 'test-token',
  isAuthenticated: true,
  user: {
    id: 'U1',
    name: 'Aarav',
    email: 'aarav@example.com',
    city: 'Bengaluru',
    delivery_address: 'Indiranagar',
    diet: 'veg',
    allergens: ['peanut'],
    default_budget: 500,
  },
};

function renderAt(path: string) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

describe('public landing page and routing guards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue(unauthenticatedState);
  });

  it('renders public landing page at / for unauthenticated visitors without redirecting to /login', () => {
    renderAt('/');

    expect(window.location.pathname).toBe('/');
    expect(
      screen.getByRole('heading', {
        name: /Your Food\. Your Way\. Powered by Genie\./i,
      })
    ).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Sign In' })[0]).toHaveAttribute(
      'href',
      '/login'
    );
    expect(screen.getAllByRole('link', { name: 'Get Started' })[0]).toHaveAttribute(
      'href',
      '/signup'
    );
  });

  it('renders all major landing sections and real dataset cities', () => {
    renderAt('/');

    expect(
      screen.getByRole('heading', { name: /From craving to doorstep/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /Six Indian cities, 120 curated kitchens/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /Meet Genie, your safety-first food companion/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /Your AI assistants can order from Twiggy too\./i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /Guardrails enforced in code, not just prompts/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /Ready to meet Genie\?/i })
    ).toBeInTheDocument();

    for (const city of ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune']) {
      expect(screen.getByRole('button', { name: city })).toBeInTheDocument();
    }
  });

  it('switches city showcase cards and Genie scenario tabs interactively', () => {
    renderAt('/');

    fireEvent.click(screen.getByRole('button', { name: 'Delhi' }));
    expect(screen.getByText('Dragon Express 9')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Large-order guardrail' }));
    expect(
      screen.getByText(/Exceeds ₹2,000 guardrail/i)
    ).toBeInTheDocument();
    expect(screen.getAllByText('₹2,058').length).toBeGreaterThan(0);
  });

  it('renders /login and /signup directly for unauthenticated visitors', () => {
    renderAt('/login');
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();

    renderAt('/signup');
    expect(
      screen.getByRole('heading', { name: 'Create your profile' })
    ).toBeInTheDocument();
  });

  it.each(['/dashboard', '/genie', '/orders', '/profile'])(
    'redirects unauthenticated visitor from protected route %s to /login',
    (route) => {
      renderAt(route);
      expect(window.location.pathname).toBe('/login');
      expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    }
  );

  it('redirects unknown paths to the public landing page /', () => {
    renderAt('/some-nonexistent-page');
    expect(window.location.pathname).toBe('/');
    expect(
      screen.getByRole('heading', {
        name: /Your Food\. Your Way\. Powered by Genie\./i,
      })
    ).toBeInTheDocument();
  });

  it('shows Open Dashboard CTA on / when authenticated', () => {
    mockUseAuth.mockReturnValue(authenticatedState);
    renderAt('/');

    const dashboardLinks = screen.getAllByRole('link', { name: /Open Dashboard/i });
    expect(dashboardLinks.length).toBeGreaterThan(0);
    expect(dashboardLinks[0]).toHaveAttribute('href', '/dashboard');
  });

  it('synchronizes URL when switching between Sign in and Create account tabs', () => {
    renderAt('/login');

    expect(window.location.pathname).toBe('/login');
    expect(screen.getByRole('link', { name: /Back to home/i })).toHaveAttribute(
      'href',
      '/'
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Create account' }));
    expect(window.location.pathname).toBe('/signup');
    expect(
      screen.getByRole('heading', { name: 'Create your profile' })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Sign in' }));
    expect(window.location.pathname).toBe('/login');
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });

  it('supports inline Login/Signup switcher links and redirects authenticated users away from /login', () => {
    renderAt('/login');
    fireEvent.click(screen.getByRole('link', { name: 'Create an account' }));
    expect(window.location.pathname).toBe('/signup');
    expect(
      screen.getByRole('heading', { name: 'Create your profile' })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'Sign in' }));
    expect(window.location.pathname).toBe('/login');

    mockUseAuth.mockReturnValue(authenticatedState);
    renderAt('/login');
    expect(window.location.pathname).toBe('/dashboard');
  });
});
