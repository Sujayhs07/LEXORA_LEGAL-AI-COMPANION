'use client';

/**
 * Global Authentication Context (`AuthProvider` & `useAuth`).
 *
 * What: Holds the authenticated `User` state, verifies any saved `lexora_token` against
 *       `/api/v1/auth/me` on initial mount, and exposes `login`, `register`, `demoLogin`, `logout`.
 * Why: Ensures unauthenticated or expired sessions cannot access protected routes and
 *      syncs sign-in/sign-out across Navbar, Footer, and protected pages.
 * Used by: `app/layout.tsx`, `RequireAuth.tsx`, `Navbar.tsx`, `Footer.tsx`, and all pages.
 */

import React, { createContext, useContext, useState, useEffect } from 'react';
import { User } from './types';
import { api } from './api';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, fullName: string) => Promise<void>;
  googleLogin: (credential: string) => Promise<void>;
  demoLogin: () => Promise<void>;
  logout: () => void;
  logoutAll: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const verifySession = async () => {
      // Clear any leftover localStorage session so closing the website always ends auth
      localStorage.removeItem('lexora_token');
      localStorage.removeItem('lexora_user');

      const token = sessionStorage.getItem('lexora_token');
      if (!token) {
        sessionStorage.removeItem('lexora_user');
        if (active) setLoading(false);
        return;
      }

      try {
        const verifiedUser = await api.getMe();
        if (active) {
          setUser(verifiedUser);
          sessionStorage.setItem('lexora_user', JSON.stringify(verifiedUser));
        }
      } catch {
        sessionStorage.removeItem('lexora_token');
        sessionStorage.removeItem('lexora_user');
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    };
    verifySession();
    return () => {
      active = false;
    };
  }, []);

  const login = async (email: string, password: string) => {
    const res = await api.login(email, password);
    setUser({
      id: res.user_id,
      email: res.email,
      full_name: res.full_name,
      account_type: res.account_type,
    });
  };

  const register = async (email: string, password: string, fullName: string) => {
    const res = await api.register(email, password, fullName);
    setUser({
      id: res.user_id,
      email: res.email,
      full_name: res.full_name,
      account_type: res.account_type,
    });
  };

  const googleLogin = async (credential: string) => {
    const res = await api.googleLogin(credential);
    setUser({
      id: res.user_id,
      email: res.email,
      full_name: res.full_name,
      account_type: res.account_type,
    });
  };

  const demoLogin = async () => {
    const res = await api.demoLogin();
    setUser(res.user);
  };

  const logout = () => {
    void api.logout();
    setUser(null);
  };

  const logoutAll = () => {
    void api.logoutAllSessions();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, googleLogin, demoLogin, logout, logoutAll }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
