import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  apiRequest,
  getRoleFromPath,
  getStoredToken,
  setStoredToken,
  getLegacyToken,
  clearLegacyToken,
  TOKEN_KEYS,
} from '../services/api.js';

const AuthContext = createContext(null);
const ROLES = ['user', 'broker', 'admin'];

export function AuthProvider({ children }) {
  const location = useLocation();
  const [sessions, setSessions] = useState({ user: null, broker: null, admin: null });
  const [loading, setLoading] = useState(true);

  const loadRoleSession = useCallback(async (role) => {
    const token = getStoredToken(role);
    if (!token) return null;
    try {
      const res = await apiRequest('/auth/me', { authRole: role });
      if (res.user?.role === role) return res.user;
      setStoredToken(null, role);
      return null;
    } catch {
      setStoredToken(null, role);
      return null;
    }
  }, []);

  const loadAllSessions = useCallback(async () => {
    try {
      // Seamless migration if an older single-key token exists
      const legacy = getLegacyToken();
      if (legacy) {
        try {
          const res = await apiRequest('/auth/me', {
            headers: { Authorization: `Bearer ${legacy}` },
          });
          if (res.user?.role && TOKEN_KEYS[res.user.role]) {
            if (!getStoredToken(res.user.role)) {
              setStoredToken(legacy, res.user.role);
            }
          }
        } catch {
          // invalid legacy token
        } finally {
          clearLegacyToken();
        }
      }

      const [userAcc, brokerAcc, adminAcc] = await Promise.all([
        loadRoleSession('user'),
        loadRoleSession('broker'),
        loadRoleSession('admin'),
      ]);
      setSessions({ user: userAcc, broker: brokerAcc, admin: adminAcc });
    } finally {
      setLoading(false);
    }
  }, [loadRoleSession]);

  useEffect(() => {
    loadAllSessions();
  }, [loadAllSessions]);

  // Keep independent panel sessions synchronized across open tabs without colliding.
  // Admin tabs keep their own sessionStorage token so multiple admins (e.g., NENu & kartik)
  // can remain signed in simultaneously without one login kicking out the other.
  useEffect(() => {
    const onStorage = (event) => {
      const changedRole = ROLES.find((r) => TOKEN_KEYS[r] === event.key);
      if (!changedRole) return;
      if (changedRole === 'admin') {
        try {
          if (sessionStorage.getItem(TOKEN_KEYS.admin)) return;
        } catch {
          return;
        }
      }
      loadRoleSession(changedRole).then((account) => {
        setSessions((prev) => ({ ...prev, [changedRole]: account }));
      });
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [loadRoleSession]);

  const routeRole = getRoleFromPath(location.pathname);
  const activeUser = routeRole
    ? sessions[routeRole]
    : sessions.user || sessions.broker || sessions.admin || null;

  const login = async (credentials) => {
    const res = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
    const role = res.user?.role || 'user';
    setStoredToken(res.token, role);
    setSessions((prev) => ({ ...prev, [role]: res.user }));
    return res.user;
  };

  const register = async (payload) => {
    const res = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const role = res.user?.role || 'user';
    setStoredToken(res.token, role);
    setSessions((prev) => ({ ...prev, [role]: res.user }));
    return res.user;
  };

  const logout = async (targetRole) => {
    const role = targetRole || routeRole || activeUser?.role || 'user';
    try {
      if (getStoredToken(role)) {
        await apiRequest('/auth/logout', { method: 'POST', authRole: role });
      }
    } catch {
      // Proceed with local sign-out regardless
    } finally {
      setStoredToken(null, role);
      setSessions((prev) => ({ ...prev, [role]: null }));
    }
  };

  const updateUserState = (nextUser) => {
    if (!nextUser?.role) return;
    setSessions((prev) => ({ ...prev, [nextUser.role]: nextUser }));
  };

  return (
    <AuthContext.Provider
      value={{
        user: activeUser,
        sessions,
        loading,
        isAuthenticated: Boolean(activeUser),
        isAdmin: Boolean(sessions.admin),
        isBroker: Boolean(sessions.broker),
        isUser: Boolean(sessions.user),
        login,
        register,
        logout,
        refreshSession: loadAllSessions,
        updateUserState,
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
