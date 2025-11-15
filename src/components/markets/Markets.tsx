import { useMemo } from 'react';
import { useMarkets } from '../../hooks/useMarkets';
import { Section } from './Section';

export function Markets() {
  const { data, isLoading, error, refresh, lastUpdatedAt } = useMarkets();
  const refreshSeconds = useMemo(() => {
    const raw = Number.parseInt(import.meta.env.VITE_MARKETS_REFRESH_MS ?? '60000', 10);
    return Math.max(Math.round(raw / 1000), 1);
  }, []);

  const secondsSinceUpdate = lastUpdatedAt ? Math.floor((Date.now() - lastUpdatedAt) / 1000) : null;

  return (
    <section className="mt-16 space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Рынок криптовалют</h2>
          <p className="text-sm text-gray-500">
            Актуальные данные. Обновляем каждые {refreshSeconds} сек.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-gray-500">
          {secondsSinceUpdate !== null && (
            <span>Обновлено {secondsSinceUpdate} сек назад</span>
          )}
          <button
            type="button"
            onClick={refresh}
            className="rounded-full border border-gray-200 px-3 py-1 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-300"
          >
            Обновить
          </button>
        </div>
      </header>

      {error && (
        <p className="text-xs text-yellow-700" role="status">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        <Section
          title="Лидеры роста"
          description="Топ-10 монет по приросту за 24 часа"
          coins={data?.topGainers ?? []}
          accent="emerald"
          isLoading={isLoading && !data}
        />
        <Section
          title="Просевшие активы"
          description="Топ-10 монет по снижению за 24 часа"
          coins={data?.topDecliners ?? []}
          accent="rose"
          isLoading={isLoading && !data}
        />
        <Section
          title="Лидеры по капитализации"
          description="Топ-10 монет по капитализации рынка"
          coins={data?.topMarketCap ?? []}
          accent="purple"
          isLoading={isLoading && !data}
        />
      </div>
    </section>
  );
}
