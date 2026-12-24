import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchMe = async () => {
    const token = localStorage.getItem('pharmacy_token');
    if (!token) {
      setUser(null);
      setSettings(null);
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      setSettings(data.settings);
    } catch {
      localStorage.removeItem('pharmacy_token');
      setUser(null);
      setSettings(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMe();
  }, []);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('pharmacy_token', data.token);
    await fetchMe();
    return data;
  };

  const logout = () => {
    localStorage.removeItem('pharmacy_token');
    setUser(null);
    setSettings(null);
  };

  const refreshSettings = async () => {
    const { data } = await api.get('/settings');
    setSettings(data.data);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        loading,
        login,
        logout,
        refreshSettings,
        isAdmin: user?.role === 'ADMIN',
        canManageStock: user?.role === 'ADMIN' || user?.role === 'PHARMACIST',
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
