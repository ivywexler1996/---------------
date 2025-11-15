import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { marketsApi } from '../lib/api';

interface CoinMarket {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number;
  market_cap: number;
  total_volume: number;
  price_change_percentage_24h: number | null;
}

export interface MarketsData {
  topMarketCap: NormalizedCoin[];
  topGainers: NormalizedCoin[];
  topDecliners: NormalizedCoin[];
}

export interface NormalizedCoin {
  id: string;
  symbol: string;
  name: string;
  image: string;
  price: number;
  marketCap: number;
  volume: number;
  change24h: number;
}

interface UseMarketsState {
  data: MarketsData | null;
  isLoading: boolean;
  error: string | null;
  lastUpdatedAt: number | null;
  refresh: () => Promise<void>;
}

const VS_CURRENCY = import.meta.env.VITE_MARKETS_VS ?? 'usd';
const PER_PAGE = Number.parseInt(import.meta.env.VITE_MARKETS_PER_PAGE ?? '100', 10);
const REFRESH_MS = Number.parseInt(import.meta.env.VITE_MARKETS_REFRESH_MS ?? '120000', 10);
const MIN_MARKET_CAP = Number.parseInt(import.meta.env.VITE_MARKETS_MIN_CAP ?? '50000000', 10);
const MIN_VOLUME = Number.parseInt(import.meta.env.VITE_MARKETS_MIN_VOLUME ?? '10000000', 10);

export function useMarkets(): UseMarketsState {
  const [data, setData] = useState<MarketsData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const intervalRef = useRef<number | null>(null);

  const normalize = useCallback((coins: CoinMarket[]): MarketsData => {
    const filtered = coins.filter(coin =>
      coin.market_cap >= MIN_MARKET_CAP && coin.total_volume >= MIN_VOLUME
    );

    const topMarketCap = coins.slice(0, 10).map(toNormalizedCoin);

    const topGainers = [...filtered]
      .sort((a, b) => (b.price_change_percentage_24h ?? -Infinity) - (a.price_change_percentage_24h ?? -Infinity))
      .slice(0, 10)
      .map(toNormalizedCoin);

    const topDecliners = [...filtered]
      .sort((a, b) => (a.price_change_percentage_24h ?? Infinity) - (b.price_change_percentage_24h ?? Infinity))
      .slice(0, 10)
      .map(toNormalizedCoin);

    return { topMarketCap, topGainers, topDecliners };
  }, []);

  const fetchMarkets = useCallback(async () => {
    if (controllerRef.current) {
      controllerRef.current.abort();
    }
    const controller = new AbortController();
    controllerRef.current = controller;

    setIsLoading(true);
    setError(null);

    try {
      const raw = await marketsApi.fetch<CoinMarket[]>(
        {
          vs_currency: VS_CURRENCY,
          per_page: PER_PAGE,
          price_change_percentage: '1h,24h'
        },
        { signal: controller.signal }
      );
      const normalized = normalize(raw);

      setData(normalized);
      setLastUpdatedAt(Date.now());
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      const silent = (err as Error & { silent?: boolean })?.silent;
      if (!silent) {
        console.error(err);
        if (err instanceof Error && err.message) {
          setError(err.message);
        } else {
          setError('Не удалось загрузить рыночные данные. Попробуйте позже.');
        }
      }
    } finally {
      setIsLoading(false);
    }
  }, [normalize]);

  const refresh = useCallback(async () => {
    await fetchMarkets();
  }, [fetchMarkets]);

  useEffect(() => {
    const stop = () => {
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };

    const start = () => {
      stop();
      fetchMarkets();
      intervalRef.current = window.setInterval(fetchMarkets, REFRESH_MS);
    };

    start();

    const handleVisibility = () => {
      if (document.hidden) {
        stop();
      } else {
        start();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      stop();
      document.removeEventListener('visibilitychange', handleVisibility);
      controllerRef.current?.abort();
    };
  }, [fetchMarkets]);

  return useMemo(
    () => ({ data, isLoading, error, lastUpdatedAt, refresh }),
    [data, isLoading, error, lastUpdatedAt, refresh]
  );
}

function toNormalizedCoin(coin: CoinMarket): NormalizedCoin {
  return {
    id: coin.id,
    symbol: coin.symbol.toUpperCase(),
    name: coin.name,
    image: coin.image,
    price: coin.current_price,
    marketCap: coin.market_cap,
    volume: coin.total_volume,
    change24h: coin.price_change_percentage_24h ?? 0,
  };
}
