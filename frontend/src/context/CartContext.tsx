import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from './AuthContext';
import type { CartSummary, OrderPreview } from '../types/api';

interface CartContextValue {
  cart: CartSummary | null;
  loading: boolean;
  mutating: boolean;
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
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [activePreview, setActivePreview] = useState<OrderPreview | null>(null);

  const refreshCart = useCallback(async () => {
    if (!isAuthenticated) {
      setCart(null);
      return null;
    }
    setLoading(true);
    try {
      const next = await api.getCart();
      setCart(next);
      return next;
    } catch {
      return null;
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated && token) {
      refreshCart();
    } else {
      setCart(null);
      setActivePreview(null);
    }
  }, [isAuthenticated, token, refreshCart]);

  const addItem = useCallback(async (dishId: string, quantity = 1) => {
    setMutating(true);
    try {
      const next = await api.addToCart(dishId, quantity);
      setCart(next);
      setActivePreview(null);
      return next;
    } finally {
      setMutating(false);
    }
  }, []);

  const updateItem = useCallback(async (dishId: string, quantity: number) => {
    setMutating(true);
    try {
      const next = await api.updateCartItem(dishId, quantity);
      setCart(next);
      setActivePreview(null);
      return next;
    } finally {
      setMutating(false);
    }
  }, []);

  const removeItem = useCallback(async (dishId: string) => {
    setMutating(true);
    try {
      const next = await api.removeFromCart(dishId);
      setCart(next);
      setActivePreview(null);
      return next;
    } finally {
      setMutating(false);
    }
  }, []);

  const clearCart = useCallback(async () => {
    setMutating(true);
    try {
      const next = await api.clearCart();
      setCart(next);
      setActivePreview(null);
      return next;
    } finally {
      setMutating(false);
    }
  }, []);

  const itemCount =
    cart?.item_count ?? (cart?.items ? cart.items.reduce((sum, item) => sum + item.quantity, 0) : 0);

  return (
    <CartContext.Provider
      value={{
        cart,
        loading,
        mutating,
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
