import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import api from '../api/axios';
import {
  AUTH_STORAGE_KEYS,
  clearStoredAuth,
  getExpectedToken,
  getExpectedUnit,
  getStoredActiveUnit,
  getStoredToken,
  isProtectedPath,
  redirectForSessionChange,
  setExpectedSession,
} from './sessionSync';

import { canUserAccessService } from './permissions';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => getStoredToken());
  const [loading, setLoading] = useState(true);
  const [activeUnit, setActiveUnitState] = useState(
    () => getStoredActiveUnit() || '3AB'
  );
  const userRef = useRef(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const clearAuth = useCallback(() => {
    setUser(null);
    setToken(null);
    clearStoredAuth();
  }, []);

  // Validate token on mount and bind this tab to that exact token
  useEffect(() => {
    const validateToken = async () => {
      const storedToken = getStoredToken();
      if (!storedToken) {
        setExpectedSession(null, null);
        setLoading(false);
        return;
      }

      const initialUnit = getStoredActiveUnit();
      setExpectedSession(storedToken, initialUnit || null);

      try {
        const response = await api.get('/auth/me');
        // If another tab swapped the token while /auth/me was in flight, let sync handle it
        if (getStoredToken() !== storedToken) {
          redirectForSessionChange(getStoredToken());
          return;
        }

        if (response.data.success) {
          const userData = response.data.data;
          setUser(userData);
          setToken(storedToken);

          const isLead = userData.roles?.includes('lead_admin');
          const resolvedUnit = isLead
            ? (getStoredActiveUnit() || userData.unit || '3AB')
            : (userData.unit || '3AB');
          localStorage.setItem(AUTH_STORAGE_KEYS.ACTIVE_UNIT_KEY, resolvedUnit);
          setActiveUnitState(resolvedUnit);
          setExpectedSession(storedToken, resolvedUnit);
        } else {
          clearAuth();
        }
      } catch (err) {
        if (!err?.isSessionMismatch) {
          const status = err?.response?.status;
          // Only force signout on explicit auth rejection (401/403).
          // Keep the session on transient reloads (e.g., mobile Desktop Site toggle),
          // timeouts, offline blips, or temporary 5xx cold-start errors.
          if (status === 401 || status === 403) {
            clearAuth();
          }
        }
      } finally {
        setLoading(false);
      }
    };

    validateToken();
  }, [clearAuth]);

  // Keep all tabs in the same browser profile strictly in sync
  useEffect(() => {
    const syncWithStorage = (changedKey, newValue) => {
      // localStorage.clear() fires a storage event with key === null
      const tokenChanged =
        changedKey === null || changedKey === AUTH_STORAGE_KEYS.TOKEN_KEY;
      const unitChanged = changedKey === AUTH_STORAGE_KEYS.ACTIVE_UNIT_KEY;

      if (tokenChanged) {
        const latestToken = getStoredToken();
        const currentExpected = getExpectedToken();
        if (latestToken === currentExpected) return;

        // Public login/register tab with no bound session should not be interrupted
        if (currentExpected === null && !isProtectedPath()) {
          setToken(latestToken);
          return;
        }

        if (!latestToken) {
          const wasAuthenticated = currentExpected !== null || !!userRef.current;
          clearAuth();
          if (wasAuthenticated && isProtectedPath()) {
            redirectForSessionChange(null);
          }
          return;
        }

        redirectForSessionChange(latestToken);
        return;
      }

      if (unitChanged && newValue && getExpectedToken() !== null) {
        const currentUnit = getExpectedUnit();
        if (newValue === currentUnit) return;

        const isLead = userRef.current?.roles?.includes('lead_admin');
        if (isLead && isProtectedPath()) {
          window.location.reload();
        } else if (isLead) {
          setActiveUnitState(newValue);
          setExpectedSession(getExpectedToken(), newValue);
        }
      }
    };

    const handleStorage = (event) => {
      if (event.storageArea !== localStorage) return;
      syncWithStorage(event.key, event.newValue);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      const latestToken = getStoredToken();
      if (latestToken !== getExpectedToken()) {
        syncWithStorage(AUTH_STORAGE_KEYS.TOKEN_KEY, latestToken);
        return;
      }
      const latestUnit = getStoredActiveUnit();
      if (latestUnit && latestUnit !== getExpectedUnit()) {
        syncWithStorage(AUTH_STORAGE_KEYS.ACTIVE_UNIT_KEY, latestUnit);
      }
    };

    window.addEventListener('storage', handleStorage);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('storage', handleStorage);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [clearAuth]);

  const login = useCallback(async (identifier, password, chosenUnit) => {
    const response = await api.post('/auth/login', { identifier, password });

    if (response.data.success) {
      const { token: newToken, user: userData, mustChangePassword } = response.data.data;

      // If lead_admin, lock to chosen battalion from login; otherwise strictly lock to user's database unit
      const isLead = userData.roles?.includes('lead_admin');
      const unit = isLead ? (chosenUnit || userData.unit || '3AB') : (userData.unit || '3AB');

      setExpectedSession(newToken, unit);
      localStorage.setItem(AUTH_STORAGE_KEYS.TOKEN_KEY, newToken);
      localStorage.setItem(AUTH_STORAGE_KEYS.ACTIVE_UNIT_KEY, unit);
      setToken(newToken);
      setUser(userData);
      setActiveUnitState(unit);

      return {
        mustChangePassword,
        profileCompleted: userData.profileCompleted,
        user: userData,
      };
    } else {
      throw new Error(response.data.message || 'Login failed');
    }
  }, []);

  const sendCadetRegisterOtp = useCallback(async (payload) => {
    const response = await api.post('/auth/cadet-register/send-otp', payload);
    if (response.data.success) {
      return response.data;
    }
    throw new Error(response.data.message || 'Failed to send verification code');
  }, []);

  const registerCadet = useCallback(async (cadetData) => {
    const response = await api.post('/auth/cadet-register', cadetData);
    if (response.data.success) {
      const { token: newToken, user: userData } = response.data.data;
      const targetUnit = userData.unit || cadetData.unit || '3AB';

      setExpectedSession(newToken, targetUnit);
      localStorage.setItem(AUTH_STORAGE_KEYS.TOKEN_KEY, newToken);
      localStorage.setItem(AUTH_STORAGE_KEYS.ACTIVE_UNIT_KEY, targetUnit);
      setToken(newToken);
      setUser(userData);
      setActiveUnitState(targetUnit);
      return {
        profileCompleted: userData.profileCompleted,
        user: userData,
      };
    } else {
      throw new Error(response.data.message || 'Cadet registration failed');
    }
  }, []);

  const updateUser = useCallback((updatedUserData) => {
    setUser((prev) => ({ ...prev, ...updatedUserData }));
  }, []);

  const logout = useCallback(() => {
    clearAuth();
    window.location.href = '/login';
  }, [clearAuth]);

  const setActiveUnit = useCallback((unitCode) => {
    setExpectedSession(getExpectedToken(), unitCode);
    localStorage.setItem(AUTH_STORAGE_KEYS.ACTIVE_UNIT_KEY, unitCode);
    setActiveUnitState(unitCode);
  }, []);

  // ── Role helpers ──────────────────────────────────────────
  const isAuthenticated = !!user && !!token;

  const isLeadAdmin = user?.roles?.includes('lead_admin') ?? false;
  const isCTO = user?.roles?.includes('cto') ?? false;
  const isSUOAdmin = user?.roles?.includes('suo') ?? false;
  const isAssistant = user?.roles?.includes('assistant') ?? false;
  const isAdmin = isLeadAdmin || isCTO || isSUOAdmin || isAssistant;
  const isCadet = user?.roles?.includes('ncc-cdt') ?? false;

  const hasServiceAccess = useCallback(
    (serviceKey) => canUserAccessService(user, serviceKey),
    [user]
  );

  const hasRole = useCallback(
    (role) => user?.roles?.includes(role) ?? false,
    [user]
  );

  const hasAnyRole = useCallback(
    (roles) => roles.some((r) => user?.roles?.includes(r)),
    [user]
  );

  const value = {
    user,
    token,
    loading,
    activeUnit,
    login,
    sendCadetRegisterOtp,
    registerCadet,
    logout,
    updateUser,
    setActiveUnit,
    isAuthenticated,
    isLeadAdmin,
    isCTO,
    isSUOAdmin,
    isAssistant,
    isAdmin,
    isCadet,
    hasServiceAccess,
    hasRole,
    hasAnyRole,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export default AuthContext;
