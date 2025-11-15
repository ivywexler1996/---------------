import { useMemo } from 'react';
import { SUPPORTED_ASSETS } from '../data/assets';
import { useAssets } from '../contexts/AssetsContext';

const REFRESH_SECONDS = Math.max(
  Number.parseInt(import.meta.env.VITE_MARKETS_REFRESH_MS ?? '60000', 10) / 1000,
  1
);

const QUOTE_TTL_SECONDS = Math.max(
  Number.parseInt(import.meta.env.VITE_QUOTE_TTL_MS ?? '60000', 10) / 1000,
  1
);

const SAMPLE_ASSETS = ['BTC', 'ETH', 'USDT', 'SOL', 'LTC'];

export function LimitsSummary() {
  const { assets } = useAssets();
  const assetPool = assets.length > 0 ? assets : SUPPORTED_ASSETS;

  const serviceFeeRange = useMemo(() => {
    const fees = assetPool.map(asset => asset.serviceFeeBps ?? 0).filter(Boolean);
    if (!fees.length) return null;
    const min = Math.min(...fees);
    const max = Math.max(...fees);
    return {
      minPercent: min / 100,
      maxPercent: max / 100,
    };
  }, [assetPool]);

  const assetMap = useMemo(
    () =>
      assetPool.reduce<Record<string, typeof assetPool[number]>>((acc, asset) => {
        acc[asset.symbol] = asset;
        return acc;
      }, {}),
    [assetPool]
  );

  return (
    <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm space-y-5">
      <header className="space-y-1">
        <h2 className="text-xl font-semibold text-gray-900">Лимиты и комиссии</h2>
        <p className="text-sm text-gray-500">
          Краткая сводка по курсам, комиссиям и минимальным суммам обмена.
        </p>
      </header>

      <div className="space-y-3 text-sm text-gray-700">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">Актуальность курсов</h3>
          <ul className="mt-2 space-y-1 text-sm text-gray-600">
            <li>
              Курс фиксируется на {QUOTE_TTL_SECONDS} сек.
            </li>
            <li>
              Цены обновляются каждые {REFRESH_SECONDS} сек.
            </li>
          </ul>
        </div>

        {serviceFeeRange && (
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Комиссии сервиса</h3>
            <p className="mt-2 text-sm text-gray-600">
              От {serviceFeeRange.minPercent.toFixed(2)}% до {serviceFeeRange.maxPercent.toFixed(2)}% — зависит от пары и сети.
            </p>
          </div>
        )}

        <div>
          <h3 className="text-sm font-semibold text-gray-900">Комиссии сети (пример)</h3>
          <ul className="mt-2 space-y-1 text-sm text-gray-600">
            {SAMPLE_ASSETS.map(symbol => {
              const asset = assetMap[symbol];
              if (!asset) return null;
              const networkFee = asset.networkFee;
              return (
                <li key={symbol}>
                  {symbol}: {networkFee ? `${networkFee} ${symbol}` : 'зависит от нагрузки сети'}
                </li>
              );
            })}
            <li>Итоговая комиссия сети уточняется при оформлении заявки.</li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-gray-900">Минимальная сумма обмена</h3>
          <ul className="mt-2 space-y-1 text-sm text-gray-600">
            {SAMPLE_ASSETS.map(symbol => {
              const asset = assetMap[symbol];
              if (!asset) return null;
              return (
                <li key={symbol}>
                  {symbol}: {asset.minAmount} {symbol}
                </li>
              );
            })}
            <li>Для остальных активов — смотрите в конвертере перед оформлением.</li>
          </ul>
        </div>
      </div>
    </section>
  );
}
