import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import api, { registerSessionExpiredHandler } from '../../lib/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('ds_user');
    return saved ? JSON.parse(saved) : null;
  });

  const [loading, setLoading] = useState(false);

  const clearSession = () => {
    localStorage.removeItem('ds_access_token');
    localStorage.removeItem('ds_refresh_token');
    localStorage.removeItem('ds_user');
    setUser(null);
  };

  useEffect(() => {
    registerSessionExpiredHandler(() => {
      clearSession();
      toast.error('Session expired. Please login again.');
    });

    return () => registerSessionExpiredHandler(null);
  }, []);

  const login = async (email, password) => {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', {
        email: String(email || '').trim().toLowerCase(),
        password
      });
      localStorage.setItem('ds_access_token', data.accessToken);
      localStorage.setItem('ds_refresh_token', data.refreshToken);
      localStorage.setItem('ds_user', JSON.stringify(data.user));
      setUser(data.user);
      toast.success('Logged in successfully');
      return data.user;
    } finally {
      setLoading(false);
    }
  };

  const register = async (payload) => {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/register', {
        ...payload,
        email: String(payload.email || '').trim().toLowerCase()
      });
      localStorage.setItem('ds_access_token', data.accessToken);
      localStorage.setItem('ds_refresh_token', data.refreshToken);
      localStorage.setItem('ds_user', JSON.stringify(data.user));
      setUser(data.user);
      toast.success('Account created');
      return data.user;
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    const refreshToken = localStorage.getItem('ds_refresh_token');
    try {
      await api.post('/auth/logout', { refreshToken });
    } catch {
      // noop
    }
    clearSession();
    toast.info('Logged out');
  };

  const updateUser = (nextUser) => {
    localStorage.setItem('ds_user', JSON.stringify(nextUser));
    setUser(nextUser);
  };

  const value = useMemo(
    () => ({ user, loading, login, register, logout, updateUser }),
    [user, loading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);
