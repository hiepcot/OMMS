import { createContext, useContext, useState, useEffect } from 'react';
import api from '../api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // On mount, check if we have an existing token and restore session
  useEffect(() => {
    const token = localStorage.getItem('vault_token');
    if (token) {
      api.getMe()
        .then((userData) => {
          setUser(userData);
        })
        .catch(() => {
          // Token invalid or expired — clear it
          localStorage.removeItem('vault_token');
        })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const login = async (email, password) => {
    const { token, user: userData } = await api.login(email, password);
    localStorage.setItem('vault_token', token);
    setUser(userData);
    return userData;
  };

  const loginLdap = async (username, password) => {
    const { token, user: userData } = await api.loginLdap(username, password);
    localStorage.setItem('vault_token', token);
    setUser(userData);
    return userData;
  };

  const logout = () => {
    localStorage.removeItem('vault_token');
    setUser(null);
  };

  const refreshUser = async () => {
    try {
      const userData = await api.getMe();
      setUser(userData);
    } catch { /* ignore */ }
  };

  return (
    <AuthContext.Provider value={{ user, login, loginLdap, logout, refreshUser, loading }}>
      {!loading && children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
