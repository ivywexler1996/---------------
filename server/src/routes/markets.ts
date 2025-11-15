import type { Request, Response } from 'express';
import { Router } from 'express';
import { env } from '../env';

type CachedPayload = {
  data: unknown;
  expiresAt: number;
};

let cache: CachedPayload | null = null;
let inflight: Promise<unknown> | null = null;

const router = Router();

const buildUpstreamUrl = (req: Request) => {
  const params = new URLSearchParams();
  const vsCurrency = typeof req.query.vs_currency === 'string' ? req.query.vs_currency : 'usd';
  const perPageRaw = typeof req.query.per_page === 'string' ? Number.parseInt(req.query.per_page, 10) : NaN;
  const perPage = Number.isFinite(perPageRaw) ? Math.max(1, Math.min(perPageRaw, 250)) : 100;
  const priceChange = typeof req.query.price_change_percentage === 'string'
    ? req.query.price_change_percentage
    : '1h,24h';

  params.set('vs_currency', vsCurrency);
  params.set('order', 'market_cap_desc');
  params.set('per_page', String(perPage));
  params.set('page', '1');
  params.set('price_change_percentage', priceChange);
  params.set('sparkline', 'false');

  return `${env.COINGECKO_API_URL}?${params.toString()}`;
};

const fetchMarkets = async (req: Request) => {
  const url = buildUpstreamUrl(req);

  const headers: Record<string, string> = {
    Accept: 'application/json'
  };
  if (env.COINGECKO_API_KEY) {
    headers['x-cg-demo-api-key'] = env.COINGECKO_API_KEY;
  }

  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`Upstream CoinGecko error: ${response.status} ${response.statusText}`);
  }
  return response.json();
};

router.get('/', async (req: Request, res: Response) => {
  try {
    const now = Date.now();
    if (cache && cache.expiresAt > now) {
      res.setHeader('X-Markets-Cache', 'HIT');
      return res.json(cache.data);
    }

    if (inflight) {
      const data = await inflight;
      res.setHeader('X-Markets-Cache', 'STALE');
      return res.json(data);
    }

    inflight = fetchMarkets(req);
    const data = await inflight;
    inflight = null;

    cache = {
      data,
      expiresAt: Date.now() + env.MARKETS_CACHE_TTL_MS
    };

    res.setHeader('X-Markets-Cache', 'MISS');
    return res.json(data);
  } catch (error) {
    inflight = null;
    console.error('[markets] fetch error', error);
    if (cache) {
      res.setHeader('X-Markets-Cache', 'STALE');
      return res.json(cache.data);
    }
    return res.status(502).json({
      message: 'Не удалось получить рыночные данные. Попробуйте позже.',
    });
  }
});

export const marketsRouter = router;
