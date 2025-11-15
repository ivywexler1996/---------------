import { env } from '../env';

export type SimplePriceResponse = Record<string, Record<string, number>>;

export const fetchSimplePrices = async (ids: string[], vsCurrencies: string[] = ['usd']): Promise<SimplePriceResponse> => {
  if (!ids.length) {
    return {};
  }

  const params = new URLSearchParams({
    ids: ids.join(','),
    vs_currencies: vsCurrencies.join(',')
  });

  const url = `${env.COINGECKO_SIMPLE_PRICE_URL}?${params.toString()}`;
  const headers: Record<string, string> = {};
  if (env.COINGECKO_API_KEY) {
    headers['x-cg-demo-api-key'] = env.COINGECKO_API_KEY;
  }

  const response = await fetch(url, { headers });
  if (!response.ok) {
    const errorText = await response.text().catch(() => response.statusText);
    throw new Error(`CoinGecko responded with ${response.status} ${errorText}`);
  }

  return response.json() as Promise<SimplePriceResponse>;
};
