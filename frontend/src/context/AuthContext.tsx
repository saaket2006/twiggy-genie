import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getStoredToken, onUnauthorized, setStoredToken } from '../lib/api';
import type {
  EvalTokenPayload,
  LoginPayload,
  ProfileUpdatePayload,
  SignupPayload,
  User,
} from '../types/api';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (payload: LoginPayload) => Promise<void>;
  signup: (payload: SignupPayload) => Promise<void>;
  startEvalSession: (payload: EvalTokenPayload) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  updateProfile: (payload: ProfileUpdatePayload) => Promise<User>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(() => Boolean(getStoredToken()));

  const applyToken = useCallback(async (nextToken: string, initialUser?: User) => {
    setStoredToken(nextToken);
    setToken(nextToken);
    if (initialUser) {
      setUser(initialUser);
      return;
    }
    const fetched = await api.me(nextToken);
    setUser(fetched);
  }, []);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      const stored = getStoredToken();
      if (!stored) {
        if (active) setLoading(false);
        return;
      }
      try {
        const me = await api.me(stored);
        if (active) {
          setToken(stored);
          setUser(me);
        }
      } catch {
        setStoredToken(null);
        if (active) {
          setToken(null);
          setUser(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    bootstrap();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(
    async (payload: LoginPayload) => {
      const res = await api.login(payload);
      const nextToken = res.token || res.access_token;
      if (!nextToken) throw new Error('Server did not return an auth token.');
      await applyToken(nextToken, res.user);
    },
    [applyToken]
  );

  const signup = useCallback(
    async (payload: SignupPayload) => {
      const res = await api.signup(payload);
      const nextToken = res.token || res.access_token;
      if (!nextToken) throw new Error('Server did not return an auth token.');
      await applyToken(nextToken, res.user);
    },
    [applyToken]
  );

  useEffect(() => {
    return onUnauthorized(() => {
      setToken(null);
      setUser(null);
      setLoading(false);
    });
  }, []);

  const startEvalSession = useCallback(
    async (payload: EvalTokenPayload) => {
      const res = await api.evalToken(payload);
      if (!res.token) throw new Error('Server did not return an eval token.');
      await applyToken(res.token);
    },
    [applyToken]
  );

  const logout = useCallback(() => {
    setStoredToken(null);
    setToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    if (!token) return;
    const me = await api.me(token);
    setUser(me);
  }, [token]);

  const updateProfile = useCallback(async (payload: ProfileUpdatePayload) => {
    const updated = await api.updateProfile(payload);
    setUser(updated);
    return updated;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(token && user),
        login,
        signup,
        startEvalSession,
        logout,
        refreshUser,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
