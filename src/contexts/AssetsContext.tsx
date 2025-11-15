import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode
} from 'react';
import { assetsApi } from '../lib/api';
import type { AssetOption } from '../types/token';
import { SUPPORTED_ASSETS } from '../data/assets';

interface AssetsContextValue {
  assets: AssetOption[];
  isLoading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

const AssetsContext = createContext<AssetsContextValue | null>(null);

export function AssetsProvider({ children }: { children: ReactNode }) {
  const [assets, setAssets] = useState<AssetOption[]>(SUPPORTED_ASSETS);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await assetsApi.list();
      if (response?.assets?.length) {
        setAssets(response.assets);
      }
    } catch (err) {
      console.warn('[assets] failed to load runtime assets', err);
      setError(err instanceof Error ? err.message : 'Не удалось загрузить список активов.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return (
    <AssetsContext.Provider
      value={{
        assets,
        isLoading,
        error,
        reload
      }}
    >
      {children}
    </AssetsContext.Provider>
  );
}

export const useAssets = () => {
  const context = useContext(AssetsContext);
  if (!context) {
    throw new Error('useAssets must be used within AssetsProvider');
  }
  return context;
};
