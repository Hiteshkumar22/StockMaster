import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, getStoredToken, setStoredToken } from '../services/api';
import { useTheme } from './ThemeContext';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [business, setBusiness] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const { setTheme } = useTheme();

  const applySession = useCallback(
    (data) => {
      if (data?.token) {
        setStoredToken(data.token);
      }
      if (data?.user) setUser(data.user);
      if (data?.business) setBusiness(data.business);
      if (data?.settings) {
        setSettings(data.settings);
        if (data.settings.theme) {
          setTheme(data.settings.theme);
        }
      }
    },
    [setTheme]
  );

  const refreshMe = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const data = await apiRequest('/api/auth/me');
      applySession(data);
    } catch {
      setStoredToken(null);
      setUser(null);
      setBusiness(null);
      setSettings(null);
    } finally {
      setLoading(false);
    }
  }, [applySession]);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = useCallback(
    async (email, password) => {
      const data = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      applySession(data);
      return data;
    },
    [applySession]
  );

  const register = useCallback(
    async (payload) => {
      const data = await apiRequest('/api/auth/register', {
        method: 'POST',
        body: payload,
      });
      applySession(data);
      return data;
    },
    [applySession]
  );

  const joinShop = useCallback(
    async (payload) => {
      const data = await apiRequest('/api/auth/join-shop', {
        method: 'POST',
        body: payload,
      });
      applySession(data);
      return data;
    },
    [applySession]
  );

  const demoLogin = useCallback(
    async (mode = 'shopkeeper') => {
      const data = await apiRequest('/api/auth/demo-login', {
        method: 'POST',
        body: { mode },
      });
      applySession(data);
      return data;
    },
    [applySession]
  );

  const resetDemo = useCallback(async () => {
    const data = await apiRequest('/api/auth/reset-demo', { method: 'POST' });
    applySession(data);
    return data;
  }, [applySession]);

  const logout = useCallback(async () => {
    try {
      if (getStoredToken()) {
        await apiRequest('/api/auth/logout', { method: 'POST' });
      }
    } catch {
      // Ignore network errors during logout cleanup
    } finally {
      setStoredToken(null);
      setUser(null);
      setBusiness(null);
      setSettings(null);
    }
  }, []);

  const hasRole = useCallback(
    (...roles) => Boolean(user && roles.includes(user.role)),
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        business,
        settings,
        loading,
        isAuthenticated: Boolean(user),
        businessType: business?.business_type || 'shop',
        isSupplier: business?.business_type === 'supplier',
        isShop: business?.business_type !== 'supplier',
        currencySymbol: business?.currency_symbol || '₹',
        login,
        register,
        joinShop,
        demoLogin,
        resetDemo,
        logout,
        refreshMe,
        setUser,
        setBusiness,
        setSettings,
        hasRole,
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
