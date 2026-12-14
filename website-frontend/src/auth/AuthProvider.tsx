/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { User, LoginCredentials, AuthGateway, authGateway } from './gateway';
import { queryClient } from '../lib/query-client';
import { setupAuthInterceptors } from './token';

export type AuthStatus = 'bootstrapping' | 'unauthenticated' | 'authenticated' | 'expired';

interface AuthContextValue {
  user: User | null;
  status: AuthStatus;
  login: (credentials: LoginCredentials) => Promise<void>;
  logout: () => Promise<void>;
  setExpired: () => void;
  gateway: AuthGateway;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const gateway: AuthGateway = authGateway;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>('bootstrapping');

  useEffect(() => {
    let mounted = true;

    // Register our Axios interceptors on mount.
    // The interceptor will call onLogout if token refresh fails permanently.
    setupAuthInterceptors(() => {
      if (!mounted) return;
      setUser(null);
      setStatus('expired');
      queryClient.clear();
    });

    // Attempt to restore session using the HTTP-only refresh cookie
    gateway
      .restoreSession()
      .then((sessionUser) => {
        if (!mounted) return;
        if (sessionUser.role === 'admin') {
          setUser(sessionUser);
          setStatus('authenticated');
        } else {
          // If a non-admin managed to authenticate, treat as unauthenticated
          setUser(null);
          setStatus('unauthenticated');
        }
      })
      .catch(() => {
        if (!mounted) return;
        setUser(null);
        setStatus('unauthenticated');
      });

    return () => {
      mounted = false;
    };
  }, []);

  const login = async (credentials: LoginCredentials) => {
    try {
      const sessionUser = await gateway.login(credentials);
      if (sessionUser.role !== 'admin') {
        throw new Error('Unauthorized access');
      }
      setUser(sessionUser);
      setStatus('authenticated');
    } catch (error) {
      setUser(null);
      setStatus('unauthenticated');
      throw error;
    }
  };

  const logout = async () => {
    try {
      await gateway.logout();
    } finally {
      // Clear sensitive state locally even if server logout fails
      setUser(null);
      setStatus('unauthenticated');
      queryClient.clear(); // Clear TanStack query cache
    }
  };

  const setExpired = () => {
    setUser(null);
    setStatus('expired');
    queryClient.clear();
  };

  return (
    <AuthContext.Provider value={{ user, status, login, logout, setExpired, gateway }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
