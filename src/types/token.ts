export type Network = string;

export interface AssetOption {
  id: string;
  symbol: string;
  name: string;
  network: Network;
  networkLabel: string;
  decimals: number;
  coingeckoId: string;
  image: string;
  minAmount: string;
  serviceFeeBps: number;
  networkFee?: string;
  maxAmount?: string;
  depositAddress: string;
  iconScale?: number;
  active?: boolean;
}

export interface AssetQuoteBreakdown {
  rate: string;
  serviceFee: string;
  networkFee: string;
  totalReceive: string;
}

export interface QuoteState {
  lastUpdatedAt: number | null;
  expiresAt: number | null;
  ttlMs: number;
}

export interface ConversionPayload {
  from: AssetOption;
  to: AssetOption;
  fromAmount: string;
  toAmount: string;
  quote: AssetQuoteBreakdown;
  quoteExpiresAt: number | null;
}
