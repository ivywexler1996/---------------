import { Router } from 'express';
import { env } from '../env';
import { SAMPLE_PRICE_MAP } from '../data/samplePrices';

type CacheEntry = {
  data: unknown;
  expiresAt: number;
};

type InflightEntry = {
  promise: Promise<unknown>;
};

const router = Router();

let cache: CacheEntry | null = null;
let inflight: InflightEntry | null = null;

const CACHE_TTL = env.PRICES_CACHE_TTL_MS || 60_000;

const buildUrl = (ids: string, vsCurrencies: string) => {
  const base = env.COINGECKO_SIMPLE_PRICE_URL;
  const params = new URLSearchParams({
    ids,
    vs_currencies: vsCurrencies,
  });
  return `${base}?${params.toString()}`;
};

const fetchPrices = async (ids: string, vsCurrencies: string) => {
  const url = buildUrl(ids, vsCurrencies);
  const headers: Record<string, string> = {};
  if (env.COINGECKO_API_KEY) {
    headers['x-cg-demo-api-key'] = env.COINGECKO_API_KEY;
  }
  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`CoinGecko responded with status ${response.status}`);
  }
  return response.json();
};

router.get('/', async (req, res) => {
  const ids = typeof req.query.ids === 'string' ? req.query.ids : '';
  const vsCurrencies =
    typeof req.query.vs_currencies === 'string' ? req.query.vs_currencies : 'usd';

  if (!ids) {
    return res.status(400).json({ message: 'Параметр ids обязателен.' });
  }

  const now = Date.now();

  if (cache && cache.expiresAt > now) {
    return res.json(cache.data);
  }

  if (inflight) {
    try {
      const data = await inflight.promise;
      return res.json(data);
    } catch (error) {
      inflight = null;
      console.error('[prices] inflight error', error);
      return res.status(502).json({ message: 'Не удалось обновить курсы. Попробуйте позже.' });
    }
  }

  inflight = {
    promise: fetchPrices(ids, vsCurrencies),
  };

  try {
    const data = await inflight.promise;
    cache = {
      data,
      expiresAt: Date.now() + CACHE_TTL,
    };
    inflight = null;
    return res.json(data);
  } catch (error) {
    inflight = null;
    console.error('[prices] fetch error', error);
    if (cache) {
      return res.json(cache.data);
    }
    const fallbackIds = ids
      .split(',')
      .map(id => id.trim())
      .filter(Boolean);
    const fallbackEntries = fallbackIds
      .filter(id => SAMPLE_PRICE_MAP[id] !== undefined)
      .map(id => [id, { usd: SAMPLE_PRICE_MAP[id]! }]);
    if (fallbackEntries.length > 0) {
      const fallback = Object.fromEntries(fallbackEntries);
      cache = {
        data: fallback,
        expiresAt: Date.now() + CACHE_TTL
      };
      console.warn('[prices] using fallback price map');
      return res.json(fallback);
    }
    return res.status(502).json({ message: 'Не удалось получить курсы. Попробуйте позже.' });
  }
});

export const pricesRouter = router;
