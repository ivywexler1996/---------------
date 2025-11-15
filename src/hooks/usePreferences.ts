import { useCallback, useEffect, useState } from 'react';
import { accountApi } from '../lib/api';
import type { UserPreferences } from '../types/auth';
import { useAuth } from '../contexts/AuthContext';

interface UsePreferencesResult {
  preferences: UserPreferences | null;
  isLoading: boolean;
  isSaving: boolean;
  error: string | null;
  updatePreference: (key: keyof UserPreferences, value: boolean) => Promise<void>;
  refresh: () => Promise<void>;
}

export function usePreferences(): UsePreferencesResult {
  const { accessToken, reloadUser } = useAuth();
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!accessToken) return;
    setIsLoading(true);
    setError(null);
    try {
      const response = await accountApi.getPreferences(accessToken);
      setPreferences(response.preferences);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Не удалось загрузить настройки.');
    } finally {
      setIsLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const updatePreference = useCallback(
    async (key: keyof UserPreferences, value: boolean) => {
      if (!accessToken) return;
      setIsSaving(true);
      setError(null);
      const previous = preferences;
      if (previous) {
        setPreferences({ ...previous, [key]: value });
      }
      try {
        const response = await accountApi.updatePreferences(accessToken, { [key]: value });
        setPreferences(response.preferences);
        await reloadUser();
      } catch (err) {
        console.error(err);
        if (previous) {
          setPreferences(previous);
        }
        setError(err instanceof Error ? err.message : 'Не удалось сохранить изменения.');
      } finally {
        setIsSaving(false);
      }
    },
    [accessToken, preferences, reloadUser]
  );

  return {
    preferences,
    isLoading,
    isSaving,
    error,
    updatePreference,
    refresh,
  };
}
