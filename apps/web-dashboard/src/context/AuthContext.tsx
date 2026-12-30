import { createContext, useContext, useState, type ReactNode } from 'react';
import { gatewayApi } from '../lib/api';

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: 'ADMIN' | 'SAFETY_OFFICER' | 'OPERATOR';
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const STORAGE_KEY = 'vg_auth_session';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<{ user: AuthUser; token: string } | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed?.token) {
        gatewayApi.defaults.headers.common['Authorization'] = `Bearer ${parsed.token}`;
      }
      return parsed;
    } catch {
      return null;
    }
  });

  const login = async (email: string, password: string) => {
    const { data } = await gatewayApi.post('/auth/login', { email, password });
    const next = { user: data.user, token: data.access_token };
    gatewayApi.defaults.headers.common['Authorization'] = `Bearer ${next.token}`;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setSession(next);
  };

  const logout = () => {
    delete gatewayApi.defaults.headers.common['Authorization'];
    localStorage.removeItem(STORAGE_KEY);
    setSession(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user: session?.user || null,
        token: session?.token || null,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
