import { createContext, useContext, useState, useEffect } from 'react';
import api from '../api';

const AuthContext = createContext(null);

function unwrap(response) {
  return response?.success && response.data !== undefined ? response.data : response;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // On mount, check if we have an existing token and restore session
  useEffect(() => {
    const token = localStorage.getItem('vault_token');
    if (token) {
      api.getMe()
        .then((response) => {
          const userData = unwrap(response);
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
    const { token, user: userData } = unwrap(await api.login(email, password));
    localStorage.setItem('vault_token', token);
    if (userData?.factory_id) localStorage.setItem('vault_factory_id', userData.factory_id);
    setUser(userData);
    return userData;
  };

  const loginLdap = async (username, password) => {
    const { token, user: userData } = unwrap(await api.loginLdap(username, password));
    localStorage.setItem('vault_token', token);
    if (userData?.factory_id) localStorage.setItem('vault_factory_id', userData.factory_id);
    setUser(userData);
    return userData;
  };

  const logout = () => {
    localStorage.removeItem('vault_token');
    localStorage.removeItem('vault_factory_id');
    setUser(null);
  };

  const refreshUser = async () => {
    try {
      const userData = unwrap(await api.getMe());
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
