import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { fetchMe, loginUser, registerUser } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadMe = useCallback(async () => {
    const token = localStorage.getItem('farmlink_token');
    if (!token) { setLoading(false); return; }
    try {
      const res = await fetchMe();
      setUser(res.data.user);
    } catch (err) {
      localStorage.removeItem('farmlink_token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadMe(); }, [loadMe]);

  const login = useCallback(async (email, password) => {
    const res = await loginUser({ email, password });
    localStorage.setItem('farmlink_token', res.data.token);
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const register = useCallback(async (data) => {
    const res = await registerUser(data);
    localStorage.setItem('farmlink_token', res.data.token);
    setUser(res.data.user);
    return res.data.user;
  }, []);

  // Store a JWT issued by the backend (used by Google OAuth flow and email/password login)
  const setSession = useCallback((token, userData) => {
    localStorage.setItem('farmlink_token', token);
    if (userData) {
      setUser(userData);
      return Promise.resolve(userData);
    }
    return loadMe().then(() => {
      // loadMe updates state internally
    });
  }, [loadMe]);

  const logout = useCallback(() => {
    localStorage.removeItem('farmlink_token');
    setUser(null);
  }, []);

  const contextValue = useMemo(
    () => ({ user, setUser, loading, login, register, setSession, logout, refresh: loadMe }),
    [user, loading, login, register, setSession, logout, loadMe],
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
