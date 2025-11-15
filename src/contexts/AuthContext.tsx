import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { API_BASE_URL, authApi, type AuthCredentials } from '../lib/api';
import type { AuthResponsePayload, AuthUser } from '../types/auth';

type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthContextValue {
  user: AuthUser | null;
  accessToken: string | null;
  status: AuthStatus;
  error: string | null;
  login: (credentials: AuthCredentials) => Promise<AuthResponsePayload>;
  register: (credentials: AuthCredentials) => Promise<AuthResponsePayload>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  updateProfile: (profile: { name?: string; phone?: string | null; company?: string | null }) => Promise<void>;
  changePassword: (payload: { currentPassword: string; newPassword: string }) => Promise<void>;
  uploadAvatar: (file: File) => Promise<void>;
  removeAvatar: () => Promise<void>;
  reloadUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const ACCESS_REFRESH_BUFFER_MS = 30 * 1000;
const MIN_REFRESH_DELAY_MS = 10 * 1000;

const calculateDelay = (expiresAt: string) => {
  const target = new Date(expiresAt).getTime() - ACCESS_REFRESH_BUFFER_MS;
  const delay = target - Date.now();
  return Math.max(delay, MIN_REFRESH_DELAY_MS);
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const refreshTimerRef = useRef<number | null>(null);
  const refreshPromiseRef = useRef<Promise<void> | null>(null);

  const clearRefreshTimer = useCallback(() => {
    if (refreshTimerRef.current) {
      window.clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }
  }, []);

  const clearAuthState = useCallback((nextStatus: AuthStatus = 'unauthenticated') => {
    clearRefreshTimer();
    setUser(null);
    setAccessToken(null);
    setStatus(nextStatus);
  }, [clearRefreshTimer]);

  const applyAuthPayload = useCallback(
    (payload: AuthResponsePayload) => {
      setUser(payload.user);
      setAccessToken(payload.accessToken);
      setStatus('authenticated');
      setError(null);

      clearRefreshTimer();
      const delay = calculateDelay(payload.accessTokenExpiresAt);
      refreshTimerRef.current = window.setTimeout(async () => {
        try {
          const response = await authApi.refresh();
          applyAuthPayload(response);
        } catch (err) {
          console.warn('[auth] Не удалось автоматически обновить сессию', err);
          clearAuthState('unauthenticated');
          setError(null);
        }
      }, delay);
    },
    [clearAuthState, clearRefreshTimer]
  );

  const login = useCallback(
    async (credentials: AuthCredentials) => {
      try {
        const response = await authApi.login(credentials);
        applyAuthPayload(response);
        return response;
      } catch (err) {
        if (err instanceof Error) {
          setError(err.message);
        } else {
          setError('Не удалось войти. Попробуйте ещё раз.');
        }
        throw err;
      }
    },
    [applyAuthPayload]
  );

  const register = useCallback(
    async (credentials: AuthCredentials) => {
      try {
        const response = await authApi.register(credentials);
        applyAuthPayload(response);
        return response;
      } catch (err) {
        if (err instanceof Error) {
          setError(err.message);
        } else {
          setError('Не удалось зарегистрироваться. Попробуйте ещё раз.');
        }
        throw err;
      }
    },
    [applyAuthPayload]
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch (err) {
      console.warn('[auth] Ошибка при выходе из аккаунта', err);
    } finally {
      clearAuthState('unauthenticated');
      setError(null);
    }
  }, [clearAuthState]);

  const updateProfile = useCallback(
    async (profile: { name?: string; phone?: string | null; company?: string | null }) => {
      if (!accessToken) {
        throw new Error('Требуется авторизация.');
      }

      try {
        const payload = await authApi.updateProfile(accessToken, profile);
        setUser(payload.user);
        setError(null);
      } catch (err) {
        if (err instanceof Error) {
          setError(err.message);
        } else {
          setError('Не удалось обновить профиль. Попробуйте ещё раз.');
        }
        throw err;
      }
    },
    [accessToken]
  );

  const changePassword = useCallback(
    async (payload: { currentPassword: string; newPassword: string }) => {
      if (!accessToken) {
        throw new Error('Требуется авторизация.');
      }
      try {
        const response = await authApi.changePassword(accessToken, payload);
        applyAuthPayload(response);
      } catch (err) {
        if (err instanceof Error) {
          setError(err.message);
        } else {
          setError('Не удалось обновить пароль. Попробуйте ещё раз.');
        }
        throw err;
      }
    },
    [accessToken, applyAuthPayload]
  );

  const uploadAvatar = useCallback(
    async (file: File) => {
      if (!accessToken) {
        throw new Error('Требуется авторизация.');
      }
      try {
        const response = await authApi.uploadAvatar(accessToken, file);
        setUser(response.user);
        setError(null);
      } catch (err) {
        if (err instanceof Error) {
          setError(err.message);
        } else {
          setError('Не удалось обновить аватар. Попробуйте ещё раз.');
        }
        throw err;
      }
    },
    [accessToken]
  );

  const removeAvatar = useCallback(async () => {
    if (!accessToken) {
      throw new Error('Требуется авторизация.');
    }
    try {
      const response = await authApi.deleteAvatar(accessToken);
      setUser(response.user);
      setError(null);
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Не удалось удалить аватар. Попробуйте ещё раз.');
      }
      throw err;
    }
  }, [accessToken]);

  const reloadUser = useCallback(async () => {
    if (!accessToken) return;
    try {
      const response = await authApi.me(accessToken);
      setUser(response.user);
    } catch (err) {
      console.warn('[auth] Не удалось обновить данные пользователя', err);
    }
  }, [accessToken]);

  const refresh = useCallback(async () => {
    if (!refreshPromiseRef.current) {
      refreshPromiseRef.current = (async () => {
        try {
          const response = await authApi.refresh();
          applyAuthPayload(response);
        } catch (err) {
          console.warn('[auth] Не удалось обновить сессию', err);
          clearAuthState('unauthenticated');
          setError(null);
          throw err;
        } finally {
          refreshPromiseRef.current = null;
        }
      })();
    }

    return refreshPromiseRef.current;
  }, [applyAuthPayload, clearAuthState]);

  useEffect(() => {
    let canceled = false;

    (async () => {
      try {
        await refresh();
      } catch {
        if (!canceled) {
          clearAuthState('unauthenticated');
        }
      } finally {
        if (!canceled) {
          setStatus(prev => (prev === 'loading' ? 'unauthenticated' : prev));
        }
      }
    })();

    return () => {
      canceled = true;
      clearRefreshTimer();
    };
  }, [refresh, clearAuthState, clearRefreshTimer]);

  // Warn if API host is localhost but differs from app host (cookies may not persist)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const apiHost = new URL(API_BASE_URL).hostname;
      const pageHost = window.location.hostname;
      const isLocalHost = (value: string) => ['localhost', '127.0.0.1', '::1'].includes(value);
      if (isLocalHost(apiHost) && isLocalHost(pageHost) && apiHost !== pageHost) {
        console.warn(
          `[auth] API host (${apiHost}) отличается от хоста приложения (${pageHost}). Куки могут не сохраняться.`
        );
      }
    } catch {
      // ignore parsing errors
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      accessToken,
      status,
      error,
      login,
      register,
      logout,
      refresh,
      updateProfile,
      changePassword,
      uploadAvatar,
      removeAvatar,
      reloadUser
    }),
    [user, accessToken, status, error, login, register, logout, refresh, updateProfile, changePassword, uploadAvatar, removeAvatar, reloadUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

// Note: environment/host hint belongs inside a component hook.
// Moved into AuthProvider to avoid invalid top-level hook calls.
