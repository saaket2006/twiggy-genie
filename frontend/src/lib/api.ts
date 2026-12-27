import type {
  AuthResponse,
  CartSummary,
  EvalTokenPayload,
  EvalTokenResponse,
  LoginPayload,
  MenuResponse,
  OrderPreview,
  OrderSummary,
  ProfileUpdatePayload,
  Restaurant,
  SignupPayload,
  User,
} from '../types/api';

export const TOKEN_STORAGE_KEY = 'twiggy_genie_token';
export const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;

const RAW_BASE = (import.meta.env.VITE_API_URL as string | undefined) || '';
export const API_BASE = RAW_BASE.replace(/\/$/, '');

type UnauthorizedListener = () => void;
const unauthorizedListeners = new Set<UnauthorizedListener>();

export function onUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

export function notifyUnauthorized(): void {
  setStoredToken(null);
  unauthorizedListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // ignore listener errors
    }
  });
}

export function createTimeoutSignal(
  timeoutMs: number,
  externalSignal?: AbortSignal | null
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  let timedOut = false;

  const timer = window.setTimeout(() => {
    timedOut = true;
    const err = new DOMException('Request timed out.', 'AbortError');
    controller.abort(err);
  }, timeoutMs);

  const onExternalAbort = () => {
    if (!controller.signal.aborted) {
      controller.abort(externalSignal?.reason);
    }
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      window.clearTimeout(timer);
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      window.clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
      void timedOut;
    },
  };
}

export class ApiError extends Error {
  status: number;
  detail: unknown;

  constructor(message: string, status: number, detail?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

export function getStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function extractErrorMessage(payload: unknown, fallback: string): string {
  if (!payload) return fallback;
  if (typeof payload === 'string') return payload;
  if (typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (typeof obj.detail === 'string') return obj.detail;
    if (typeof obj.message === 'string') return obj.message;
    if (typeof obj.error === 'string') return obj.error;
    if (Array.isArray(obj.detail)) {
      return obj.detail
        .map((item) => {
          if (typeof item === 'string') return item;
          if (item && typeof item === 'object' && 'msg' in item) {
            return String((item as Record<string, unknown>).msg);
          }
          return JSON.stringify(item);
        })
        .join('; ');
    }
    if (obj.detail && typeof obj.detail === 'object') {
      const inner = obj.detail as Record<string, unknown>;
      if (typeof inner.message === 'string') return inner.message;
      if (typeof inner.error === 'string') return inner.error;
      if (Array.isArray(inner.reasons)) return inner.reasons.join(', ');
    }
  }
  return fallback;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  tokenOverride?: string | null,
  timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS
): Promise<T> {
  const token = tokenOverride !== undefined ? tokenOverride : getStoredToken();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const { signal, cleanup } = createTimeoutSignal(timeoutMs, options.signal);

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      signal,
    });
  } catch (err) {
    cleanup();
    throw err;
  }

  try {
    if (res.status === 204) {
      return undefined as T;
    }

    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json')
      ? await res.json().catch(() => null)
      : await res.text().catch(() => null);

    if (!res.ok) {
      if (res.status === 401 && token) {
        notifyUnauthorized();
      }
      throw new ApiError(
        extractErrorMessage(data, `Request failed (${res.status})`),
        res.status,
        data
      );
    }

    return data as T;
  } finally {
    cleanup();
  }
}

export interface RestaurantFilters {
  city?: string;
  cuisine?: string;
  query?: string;
  min_rating?: number;
  max_price_band?: number;
  open_only?: boolean;
  max_eta_minutes?: number;
}

export interface MenuFilters {
  veg_only?: boolean;
  jain_only?: boolean;
  max_spice?: number;
  max_price?: number;
  exclude_allergens?: string;
  include_filtered_out?: boolean;
}

export const api = {
  health: () => request<{ status: string }>('/api/health', {}, null),

  signup: (payload: SignupPayload) =>
    request<AuthResponse>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, null),

  login: (payload: LoginPayload) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, null),

  evalToken: (payload: EvalTokenPayload) =>
    request<EvalTokenResponse>('/api/eval/token', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, null),

  me: (token?: string | null) => request<User>('/api/auth/me', {}, token),

  getProfile: () => request<User>('/api/profile'),

  updateProfile: (payload: ProfileUpdatePayload) =>
    request<User>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  listRestaurants: async (
    filters: RestaurantFilters = {},
    signal?: AbortSignal
  ): Promise<Restaurant[]> => {
    const params = new URLSearchParams();
    if (filters.city) params.set('city', filters.city);
    if (filters.cuisine) params.set('cuisine', filters.cuisine);
    if (filters.query) params.set('query', filters.query);
    if (filters.min_rating !== undefined && filters.min_rating > 0) {
      params.set('min_rating', String(filters.min_rating));
    }
    if (filters.max_price_band !== undefined && filters.max_price_band > 0) {
      params.set('max_price_band', String(filters.max_price_band));
    }
    if (filters.open_only) params.set('open_only', 'true');
    if (filters.max_eta_minutes !== undefined && filters.max_eta_minutes > 0) {
      params.set('max_eta_minutes', String(filters.max_eta_minutes));
    }
    const qs = params.toString();
    const res = await request<Restaurant[] | { restaurants?: Restaurant[]; items?: Restaurant[] }>(
      `/api/restaurants${qs ? `?${qs}` : ''}`,
      { signal }
    );
    if (Array.isArray(res)) return res;
    if (res && Array.isArray(res.restaurants)) return res.restaurants;
    if (res && Array.isArray(res.items)) return res.items;
    return [];
  },

  getRestaurant: (restaurantId: string, signal?: AbortSignal) =>
    request<Restaurant>(`/api/restaurants/${encodeURIComponent(restaurantId)}`, { signal }),

  getMenu: (restaurantId: string, filters: MenuFilters = {}, signal?: AbortSignal) => {
    const params = new URLSearchParams();
    if (filters.veg_only) params.set('veg_only', 'true');
    if (filters.jain_only) params.set('jain_only', 'true');
    if (filters.max_spice !== undefined && filters.max_spice >= 0) {
      params.set('max_spice', String(filters.max_spice));
    }
    if (filters.max_price !== undefined && filters.max_price > 0) {
      params.set('max_price', String(filters.max_price));
    }
    if (filters.exclude_allergens) {
      params.set('exclude_allergens', filters.exclude_allergens);
    }
    if (filters.include_filtered_out) {
      params.set('include_filtered_out', 'true');
    }
    const qs = params.toString();
    return request<MenuResponse>(
      `/api/restaurants/${encodeURIComponent(restaurantId)}/menu${qs ? `?${qs}` : ''}`,
      { signal }
    );
  },

  getCart: () => request<CartSummary>('/api/cart'),

  addToCart: (dish_id: string, quantity = 1) =>
    request<CartSummary>('/api/cart/items', {
      method: 'POST',
      body: JSON.stringify({ dish_id, quantity }),
    }),

  updateCartItem: (dish_id: string, quantity: number) =>
    request<CartSummary>(`/api/cart/items/${encodeURIComponent(dish_id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    }),

  removeFromCart: (dish_id: string) =>
    request<CartSummary>(`/api/cart/items/${encodeURIComponent(dish_id)}`, {
      method: 'DELETE',
    }),

  clearCart: () =>
    request<CartSummary>('/api/cart', {
      method: 'DELETE',
    }),

  previewOrder: (delivery_address?: string) =>
    request<OrderPreview>('/api/orders/preview', {
      method: 'POST',
      body: JSON.stringify(delivery_address ? { delivery_address } : {}),
    }),

  placeOrder: (confirmation_id: string, budget_override_confirmed = false) =>
    request<OrderSummary>('/api/orders', {
      method: 'POST',
      body: JSON.stringify({ confirmation_id, budget_override_confirmed }),
    }),

  listOrders: async (): Promise<OrderSummary[]> => {
    const res = await request<OrderSummary[] | { orders?: OrderSummary[]; items?: OrderSummary[] }>(
      '/api/orders'
    );
    if (Array.isArray(res)) return res;
    if (res && Array.isArray(res.orders)) return res.orders;
    if (res && Array.isArray(res.items)) return res.items;
    return [];
  },

  getOrder: (orderId: string) =>
    request<OrderSummary>(`/api/orders/${encodeURIComponent(orderId)}`),

  trackOrder: (orderId: string, signal?: AbortSignal) =>
    request<OrderSummary>(`/api/orders/${encodeURIComponent(orderId)}/track`, { signal }),

  cancelOrder: (orderId: string, reason?: string) =>
    request<OrderSummary>(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
      body: JSON.stringify(reason ? { reason } : {}),
    }),
};
