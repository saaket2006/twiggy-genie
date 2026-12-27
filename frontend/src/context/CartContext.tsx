import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from './AuthContext';
import type { CartSummary, OrderPreview } from '../types/api';

interface CartContextValue {
  cart: CartSummary | null;
  loading: boolean;
  mutating: boolean;
  cartError: string | null;
  clearCartError: () => void;
  itemCount: number;
  isDrawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  activePreview: OrderPreview | null;
  setActivePreview: (preview: OrderPreview | null) => void;
  refreshCart: () => Promise<CartSummary | null>;
  addItem: (dishId: string, quantity?: number) => Promise<CartSummary>;
  updateItem: (dishId: string, quantity: number) => Promise<CartSummary>;
  removeItem: (dishId: string) => Promise<CartSummary>;
  clearCart: () => Promise<CartSummary>;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, token } = useAuth();
  const [cart, setCart] = useState<CartSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [cartError, setCartError] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [activePreview, setActivePreview] = useState<OrderPreview | null>(null);

  const refreshSeqRef = useRef(0);
  const mutationQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const pendingMutationsRef = useRef(0);

  const clearCartError = useCallback(() => setCartError(null), []);

  const refreshCart = useCallback(async () => {
    if (!isAuthenticated) {
      setCart(null);
      setCartError(null);
      return null;
    }
    const seq = ++refreshSeqRef.current;
    setLoading(true);
    try {
      const next = await api.getCart();
      if (seq === refreshSeqRef.current) {
        setCart(next);
        setCartError(null);
      }
      return next;
    } catch (err) {
      if (seq === refreshSeqRef.current) {
        setCartError(err instanceof Error ? err.message : 'Could not refresh cart.');
      }
      return null;
    } finally {
      if (seq === refreshSeqRef.current) {
        setLoading(false);
      }
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated && token) {
      refreshCart();
    } else {
      refreshSeqRef.current += 1;
      setCart(null);
      setCartError(null);
      setActivePreview(null);
    }
  }, [isAuthenticated, token, refreshCart]);

  const runSerialized = useCallback(async (fn: () => Promise<CartSummary>): Promise<CartSummary> => {
    pendingMutationsRef.current += 1;
    setMutating(true);
    setCartError(null);

    const task = mutationQueueRef.current.then(
      () => fn(),
      () => fn()
    );
    mutationQueueRef.current = task.then(
      () => undefined,
      () => undefined
    );

    try {
      const next = await task;
      refreshSeqRef.current += 1;
      setCart(next);
      setActivePreview(null);
      return next;
    } finally {
      pendingMutationsRef.current -= 1;
      if (pendingMutationsRef.current === 0) {
        setMutating(false);
      }
    }
  }, []);

  const addItem = useCallback(
    (dishId: string, quantity = 1) => runSerialized(() => api.addToCart(dishId, quantity)),
    [runSerialized]
  );

  const updateItem = useCallback(
    (dishId: string, quantity: number) => runSerialized(() => api.updateCartItem(dishId, quantity)),
    [runSerialized]
  );

  const removeItem = useCallback(
    (dishId: string) => runSerialized(() => api.removeFromCart(dishId)),
    [runSerialized]
  );

  const clearCart = useCallback(
    () => runSerialized(() => api.clearCart()),
    [runSerialized]
  );

  const itemCount =
    cart?.item_count ?? (cart?.items ? cart.items.reduce((sum, item) => sum + item.quantity, 0) : 0);

  return (
    <CartContext.Provider
      value={{
        cart,
        loading,
        mutating,
        cartError,
        clearCartError,
        itemCount,
        isDrawerOpen,
        openDrawer: () => setIsDrawerOpen(true),
        closeDrawer: () => setIsDrawerOpen(false),
        activePreview,
        setActivePreview,
        refreshCart,
        addItem,
        updateItem,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
