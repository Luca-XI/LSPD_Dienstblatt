import { createContext, useContext, useState, useEffect } from 'react';

const AuthContext = createContext(null);

const TOKEN_KEY = 'lspd_token';
const USER_KEY = 'lspd_user';
const VIEW_MODE_KEY = 'lspd_view_mode';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('user');

  useEffect(() => {
    const storedToken = localStorage.getItem(TOKEN_KEY);
    const storedUser = localStorage.getItem(USER_KEY);
    const storedViewMode = localStorage.getItem(VIEW_MODE_KEY);
    if (storedToken && storedUser) {
      try {
        setToken(storedToken);
        setUser(JSON.parse(storedUser));
        setViewMode(storedViewMode === 'admin' ? 'admin' : 'user');
      } catch {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        localStorage.removeItem(VIEW_MODE_KEY);
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!token) return;
    const refreshUserData = async () => {
      try {
        const res = await fetch('/api/me/refresh', {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        });
        if (res.ok) {
          const data = await res.json();
          setUser(data);
          localStorage.setItem(USER_KEY, JSON.stringify(data));
        }
      } catch (err) {
        console.error('User refresh error:', err);
      }
    };
    const interval = setInterval(refreshUserData, 3000);
    return () => clearInterval(interval);
  }, [token]);

  const login = async (firstName, lastName, password) => {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ firstName, lastName, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Login fehlgeschlagen');
    localStorage.setItem(TOKEN_KEY, data.token);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    setToken(data.token);
    setUser(data.user);
    return data;
  };

  const changePassword = async (currentPassword, newPassword) => {
    const res = await fetch('/api/change-password', {
      method: 'POST',
      headers: {
        Authorization: token ? `Bearer ${token}` : '',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Passwort konnte nicht geändert werden');
    localStorage.setItem(TOKEN_KEY, data.token);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    setToken(data.token);
    setUser(data.user);
    return data;
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(VIEW_MODE_KEY);
    setToken(null);
    setUser(null);
    setViewMode('user');
  };

  const toggleViewMode = () => {
    const newMode = viewMode === 'admin' ? 'user' : 'admin';
    setViewMode(newMode);
    localStorage.setItem(VIEW_MODE_KEY, newMode);
  };

  const getAuthHeaders = () => ({
    Authorization: token ? `Bearer ${token}` : '',
    'Content-Type': 'application/json',
  });

  const hasFrakverwaltung = user?.frakverwaltung || user?.role === 'admin';
  const effectiveRole = hasFrakverwaltung && viewMode === 'admin' ? 'admin' : 'member';

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        login,
        logout,
        changePassword,
        getAuthHeaders,
        isAuthenticated: !!token,
        viewMode,
        toggleViewMode,
        hasFrakverwaltung,
        effectiveRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
