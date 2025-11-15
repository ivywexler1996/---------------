export interface AssetConfig {
  id: string;
  symbol: string;
  name: string;
  network: string;
  networkLabel: string;
  decimals: number;
  coingeckoId: string;
  minAmount: number;
  serviceFeeBps: number;
  networkFee: number;
  depositAddress: string;
  image: string;
  iconScale?: number | null;
  active?: boolean;
}

const RAW_ASSETS: Array<Omit<AssetConfig, 'minAmount' | 'networkFee'> & {
  minAmount: string;
  networkFee?: string | null;
}> = [
  {
    id: 'btc-bitcoin',
    symbol: 'BTC',
    name: 'Bitcoin',
    network: 'bitcoin',
    networkLabel: 'Bitcoin',
    decimals: 8,
    coingeckoId: 'bitcoin',
    minAmount: '0.0001',
    serviceFeeBps: 40,
    networkFee: '0.00005',
    depositAddress: '1NUYb28bMgEPAufiWZBTEsgJNieTm1aGNd',
    image: 'https://assets.coingecko.com/coins/images/1/large/bitcoin.png',
    iconScale: 1
  },
  {
    id: 'eth-ethereum',
    symbol: 'ETH',
    name: 'Ethereum',
    network: 'ethereum',
    networkLabel: 'Ethereum',
    decimals: 18,
    coingeckoId: 'ethereum',
    minAmount: '0.01',
    serviceFeeBps: 45,
    networkFee: '0.0025',
    depositAddress: '0x92568bdb93488baaff73dcb404376b5a69a664ef',
    image: 'https://assets.coingecko.com/coins/images/279/large/ethereum.png',
    iconScale: 0.85
  },
  {
    id: 'usdt-tron',
    symbol: 'USDT',
    name: 'Tether USD',
    network: 'tron',
    networkLabel: 'TRC-20',
    decimals: 6,
    coingeckoId: 'tether',
    minAmount: '10',
    serviceFeeBps: 35,
    networkFee: '1',
    depositAddress: 'TMW6Av8pLadPHrSHneU19eXxTy8K3us4xk',
    image: 'https://assets.coingecko.com/coins/images/325/large/Tether-logo.png',
    iconScale: 0.9
  },
  {
    id: 'trx-tron',
    symbol: 'TRX',
    name: 'TRON',
    network: 'tron',
    networkLabel: 'TRON',
    decimals: 6,
    coingeckoId: 'tron',
    minAmount: '50',
    serviceFeeBps: 35,
    networkFee: null,
    depositAddress: 'TMW6Av8pLadPHrSHneU19eXxTy8K3us4xk',
    image: 'https://assets.coingecko.com/coins/images/1094/large/tron-logo.png',
    iconScale: 0.95
  },
  {
    id: 'sol-solana',
    symbol: 'SOL',
    name: 'Solana',
    network: 'solana',
    networkLabel: 'Solana',
    decimals: 9,
    coingeckoId: 'solana',
    minAmount: '0.1',
    serviceFeeBps: 40,
    networkFee: '0.0001',
    depositAddress: '8k98UKcJkMsWtA9Qsxa39uyNwwDTAX2ercWgjXs8mw8v',
    image: 'https://assets.coingecko.com/coins/images/4128/large/solana.png',
    iconScale: 0.9
  },
  {
    id: 'doge-dogecoin',
    symbol: 'DOGE',
    name: 'Dogecoin',
    network: 'dogecoin',
    networkLabel: 'Dogecoin',
    decimals: 8,
    coingeckoId: 'dogecoin',
    minAmount: '50',
    serviceFeeBps: 45,
    networkFee: '2',
    depositAddress: 'DTsAuNv7sbVWk16gXUWZLtUnA2cQcb4aLT',
    image: 'https://assets.coingecko.com/coins/images/5/large/dogecoin.png',
    iconScale: 0.9
  },
  {
    id: 'dot-polkadot',
    symbol: 'DOT',
    name: 'Polkadot',
    network: 'polkadot',
    networkLabel: 'Polkadot',
    decimals: 10,
    coingeckoId: 'polkadot',
    minAmount: '2',
    serviceFeeBps: 45,
    networkFee: '0.01',
    depositAddress: '12iwP1BFdnWGmDbLkaCjmVadkrt7pHwDDuAyNXWYhyouSauU',
    image: 'https://assets.coingecko.com/coins/images/12171/large/polkadot.png',
    iconScale: 0.95
  },
  {
    id: 'ltc-litecoin',
    symbol: 'LTC',
    name: 'Litecoin',
    network: 'litecoin',
    networkLabel: 'Litecoin',
    decimals: 8,
    coingeckoId: 'litecoin',
    minAmount: '0.1',
    serviceFeeBps: 40,
    networkFee: '0.0005',
    depositAddress: 'LeEQqW2R5tMBvAKCQryTR6CxEHhaE6cGUG',
    image: 'https://assets.coingecko.com/coins/images/2/large/litecoin.png',
    iconScale: 0.92
  },
  {
    id: 'ada-cardano',
    symbol: 'ADA',
    name: 'Cardano',
    network: 'cardano',
    networkLabel: 'Cardano',
    decimals: 6,
    coingeckoId: 'cardano',
    minAmount: '20',
    serviceFeeBps: 40,
    networkFee: '0.3',
    depositAddress: 'addr1v9mp00a0zkseakwr7ss2r5t4qrdfmykxy5qqe2m57sew7rq2tnllz',
    image: 'https://assets.coingecko.com/coins/images/975/large/cardano.png',
    iconScale: 0.95
  }
];

export const ASSETS: AssetConfig[] = RAW_ASSETS.map(asset => ({
  ...asset,
  minAmount: Number.parseFloat(asset.minAmount),
  networkFee: asset.networkFee ? Number.parseFloat(asset.networkFee) : 0
}));

const keyFor = (symbol: string, networkLabel?: string | null) =>
  `${symbol.toLowerCase()}::${networkLabel ? networkLabel.toLowerCase() : ''}`;

const assetByKey = new Map<string, AssetConfig>();
ASSETS.forEach(asset => {
  assetByKey.set(keyFor(asset.symbol, asset.networkLabel), asset);
  assetByKey.set(keyFor(asset.symbol, undefined), asset);
});

export const findAsset = (symbol: string, networkLabel?: string | null): AssetConfig | undefined => {
  if (!symbol) return undefined;
  if (networkLabel) {
    const specific = assetByKey.get(keyFor(symbol, networkLabel));
    if (specific) return specific;
  }
  const fallback = assetByKey.get(keyFor(symbol, undefined));
  if (!fallback) return undefined;
  if (!networkLabel) {
    return fallback;
  }
  if (fallback.networkLabel.toLowerCase() === networkLabel.toLowerCase()) {
    return fallback;
  }
  return undefined;
};
