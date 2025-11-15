import type { NormalizedCoin } from '../../hooks/useMarkets';

interface TokenRowProps {
  coin: NormalizedCoin;
}

const formatter = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 2,
});

const compactNumber = new Intl.NumberFormat('ru-RU', {
  notation: 'compact',
  maximumFractionDigits: 2,
});

export function TokenRow({ coin }: TokenRowProps) {
  const changePositive = coin.change24h >= 0;

  return (
    <div className="relative flex items-center gap-3 rounded-xl border border-gray-100 bg-white px-3 py-2 shadow-sm">
      <img
        src={coin.image}
        alt={coin.name}
        loading="lazy"
        decoding="async"
        fetchPriority="low"
        className="h-10 w-10 flex-shrink-0 rounded-full bg-gray-100 object-contain"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-gray-900">{coin.symbol}</p>
            <p className="truncate text-xs text-gray-500">{coin.name}</p>
          </div>
          <p className="text-sm font-semibold text-gray-900">{formatter.format(coin.price)}</p>
        </div>
        <div className="mt-2 flex items-center justify-between text-xs text-gray-500">
          <span className={changePositive ? 'font-semibold text-emerald-600' : 'font-semibold text-rose-600'}>
            {changePositive ? '+' : ''}
            {coin.change24h.toFixed(2)}%
          </span>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline">MCap {compactNumber.format(coin.marketCap)}</span>
            <span className="hidden lg:inline">Vol {compactNumber.format(coin.volume)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
