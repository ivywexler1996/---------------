import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Save, Search as SearchIcon } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { adminApi } from '../../lib/api';
import type { AdminAssetEntry, AdminAssetSuggestion, CreateAdminAssetPayload } from '../../types/admin';
import { PillButton } from '../../components/admin/PillButton';

interface AssetDraft {
  depositAddress?: string;
  active?: boolean;
}

interface NewAssetDraft {
  symbol: string;
  name: string;
  network: string;
  networkLabel: string;
  decimals: string;
  coingeckoId: string;
  minAmount: string;
  serviceFeeBps: string;
  networkFee: string;
  depositAddress: string;
  image: string;
  iconScale: string;
  active: boolean;
}

export function AdminAssetsPage() {
  const { accessToken } = useAuth();
  const [assets, setAssets] = useState<AdminAssetEntry[]>([]);
  const [drafts, setDrafts] = useState<Record<string, AssetDraft>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<AdminAssetSuggestion[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedSuggestion, setSelectedSuggestion] = useState<AdminAssetSuggestion | null>(null);
  const [newAssetDraft, setNewAssetDraft] = useState<NewAssetDraft | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const loadAssets = useCallback(async () => {
    if (!accessToken) return;
    setIsLoading(true);
    setError(null);
    try {
      const response = await adminApi.getAssets(accessToken);
      setAssets(response.assets);
    } catch (err) {
      console.error('[admin] failed to load assets', err);
      setError(err instanceof Error ? err.message : 'Не удалось загрузить список кошельков.');
    } finally {
      setIsLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadAssets();
  }, [loadAssets]);

  const existingCoingeckoIds = useMemo(() => {
    return new Set(assets.map(asset => (asset.coingeckoId ?? '').toLowerCase()));
  }, [assets]);

  const handleDraftChange = (assetId: string, patch: AssetDraft) => {
    setDrafts(current => ({
      ...current,
      [assetId]: {
        ...current[assetId],
        ...patch,
      },
    }));
  };

  const resetDraft = (assetId: string) => {
    setDrafts(current => {
      const next = { ...current };
      delete next[assetId];
      return next;
    });
  };

  const handleSave = async (assetId: string) => {
    if (!accessToken) return;
    const asset = assets.find(item => item.id === assetId);
    if (!asset) return;
    const draft = drafts[assetId] ?? {};
    const payload: { depositAddress?: string | null; active?: boolean } = {};
    let hasChanges = false;

    if (draft.depositAddress !== undefined && draft.depositAddress !== asset.depositAddress) {
      payload.depositAddress = draft.depositAddress?.trim() ?? '';
      hasChanges = true;
    }

    if (draft.active !== undefined && draft.active !== asset.active) {
      payload.active = draft.active;
      hasChanges = true;
    }

    if (!hasChanges) {
      setStatus('Изменений нет — сохранение не требуется.');
      return;
    }

    setSavingId(assetId);
    setError(null);
    setStatus(null);
    try {
      const response = await adminApi.updateAsset(accessToken, assetId, payload);
      setAssets(current =>
        current.map(item => (item.id === assetId ? response.asset : item))
      );
      resetDraft(assetId);
      setStatus(`Изменения для ${response.asset.symbol} сохранены.`);
    } catch (err) {
      console.error('[admin] failed to update asset', err);
      setError(err instanceof Error ? err.message : 'Не удалось сохранить изменения.');
    } finally {
      setSavingId(null);
    }
  };

  const applyDefaultAddress = (assetId: string) => {
    const asset = assets.find(item => item.id === assetId);
    if (!asset) return;
    handleDraftChange(assetId, { depositAddress: asset.defaultDepositAddress });
  };

  const updateNewAssetDraft = (patch: Partial<NewAssetDraft>) => {
    setNewAssetDraft(current => (current ? { ...current, ...patch } : current));
  };

  const resetNewAsset = () => {
    setSelectedSuggestion(null);
    setNewAssetDraft(null);
  };

  const handleSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!accessToken) return;
    const query = searchQuery.trim();
    if (!query) {
      setSearchError('Введите название или символ токена.');
      return;
    }
    resetNewAsset();
    setIsSearching(true);
    setSearchError(null);
    try {
      const response = await adminApi.searchAssets(accessToken, query);
      setSearchResults(response.coins);
      if (!response.coins.length) {
        setSearchError('Ничего не найдено. Попробуйте другой запрос.');
      }
    } catch (err) {
      console.error('[admin] failed to search tokens', err);
      setSearchError(err instanceof Error ? err.message : 'Не удалось выполнить поиск.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleSelectSuggestion = (coin: AdminAssetSuggestion) => {
    if (existingCoingeckoIds.has(coin.id.toLowerCase())) {
      setSearchError('Эта сеть уже добавлена.');
      return;
    }
    setSelectedSuggestion(coin);
    setNewAssetDraft({
      symbol: coin.symbol,
      name: coin.name,
      network: '',
      networkLabel: '',
      decimals: '18',
      coingeckoId: coin.id,
      minAmount: '1',
      serviceFeeBps: '50',
      networkFee: '0',
      depositAddress: '',
      image: coin.image,
      iconScale: '1',
      active: true
    });
    setStatus(`Настройте параметры для ${coin.symbol}.`);
  };

  const handleCreateAsset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!accessToken || !newAssetDraft) return;
    const required = [
      newAssetDraft.symbol,
      newAssetDraft.name,
      newAssetDraft.network,
      newAssetDraft.networkLabel,
      newAssetDraft.decimals,
      newAssetDraft.coingeckoId,
      newAssetDraft.minAmount,
      newAssetDraft.serviceFeeBps,
      newAssetDraft.networkFee,
      newAssetDraft.depositAddress,
      newAssetDraft.image
    ];
    if (required.some(value => !String(value).trim())) {
      setError('Заполните все поля для нового актива.');
      return;
    }

    const payload: CreateAdminAssetPayload = {
      symbol: newAssetDraft.symbol.trim().toUpperCase(),
      name: newAssetDraft.name.trim(),
      network: newAssetDraft.network.trim(),
      networkLabel: newAssetDraft.networkLabel.trim(),
      decimals: Number(newAssetDraft.decimals) || 0,
      coingeckoId: newAssetDraft.coingeckoId.trim(),
      minAmount: Number(newAssetDraft.minAmount) || 0,
      serviceFeeBps: Number(newAssetDraft.serviceFeeBps) || 0,
      networkFee: Number(newAssetDraft.networkFee) || 0,
      depositAddress: newAssetDraft.depositAddress.trim(),
      image: newAssetDraft.image.trim(),
      iconScale: newAssetDraft.iconScale ? Number(newAssetDraft.iconScale) : undefined,
      active: newAssetDraft.active
    };

    setIsCreating(true);
    setError(null);
    setStatus(null);
    try {
      const response = await adminApi.createAsset(accessToken, payload);
      setAssets(current =>
        [...current, response.asset].sort((a, b) => {
          if (a.symbol === b.symbol) {
            return a.networkLabel.localeCompare(b.networkLabel);
          }
          return a.symbol.localeCompare(b.symbol);
        })
      );
      resetNewAsset();
      setSearchResults([]);
      setSearchQuery('');
      setStatus(`Добавлен новый актив ${response.asset.symbol} (${response.asset.networkLabel}).`);
    } catch (err) {
      console.error('[admin] failed to create asset', err);
      setError(err instanceof Error ? err.message : 'Не удалось добавить актив.');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Кошельки приёма</h2>
          <p className="text-sm text-gray-600">
            Управляйте актуальными адресами и включайте/отключайте сети без правок в коде.
          </p>
        </div>
        <PillButton onClick={() => void loadAssets()} disabled={isLoading}>
          <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} aria-hidden />
          Обновить
        </PillButton>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm space-y-4">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">Добавить новый актив</h3>
          <p className="text-sm text-gray-600">
            Найдите токен на CoinGecko, затем укажите адрес и параметры сети — он появится в конвертере без деплоя.
          </p>
        </div>
        <form className="flex flex-col gap-3 sm:flex-row" onSubmit={handleSearch}>
          <div className="relative flex-1">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={event => setSearchQuery(event.target.value)}
              className="w-full rounded-full border border-gray-200 px-4 py-2 pl-10 text-sm focus:border-blue-500 focus:outline-none"
              placeholder="Например, uniswap или UNI"
            />
          </div>
          <PillButton type="submit" disabled={isSearching} className="sm:self-start">
            {isSearching ? 'Ищем…' : 'Найти' }
          </PillButton>
        </form>
        {searchError && <p className="text-sm text-red-600">{searchError}</p>}
        {searchResults.length > 0 && (
          <div className="space-y-2">
            {searchResults.map(result => {
              const exists = existingCoingeckoIds.has(result.id.toLowerCase());
              return (
                <div
                  key={result.id}
                  className="flex flex-col gap-3 rounded-2xl border border-gray-100 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-3">
                    {result.image ? (
                      <img src={result.image} alt={result.name} className="h-10 w-10 rounded-full object-cover" />
                    ) : (
                      <div className="h-10 w-10 rounded-full bg-gray-100" />
                    )}
                    <div>
                      <p className="text-sm font-semibold text-gray-900">
                        {result.symbol} · {result.name}
                      </p>
                      {result.marketCapRank !== null && result.marketCapRank !== undefined && (
                        <p className="text-xs text-gray-500">Market cap rank #{result.marketCapRank}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleSelectSuggestion(result)}
                      disabled={exists}
                      className="rounded-full border border-blue-200 px-3 py-1 text-xs font-semibold text-blue-600 transition hover:border-blue-300 disabled:cursor-not-allowed disabled:border-gray-200 disabled:text-gray-400"
                    >
                      {exists ? 'Уже добавлен' : 'Выбрать'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {selectedSuggestion && newAssetDraft && (
          <form className="space-y-4 border-t border-gray-100 pt-4" onSubmit={handleCreateAsset}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-gray-900">
                  Конфигурация {selectedSuggestion.name} ({selectedSuggestion.symbol})
                </p>
                <p className="text-xs text-gray-500">Введите сеть, комиссии и адрес для приёма.</p>
              </div>
              <button
                type="button"
                onClick={resetNewAsset}
                className="text-xs font-semibold text-gray-500 hover:text-gray-700"
              >
                Очистить
              </button>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="text-xs font-semibold uppercase text-gray-500">Символ</label>
                <input
                  className="mt-1 w-full rounded-2xl border border-gray-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  value={newAssetDraft.symbol}
                  onChange={event => updateNewAssetDraft({ symbol: event.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase text-gray-500">Название</label>
                <input
                  className="mt-1 w-full rounded-2xl border border-gray-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  value={newAssetDraft.name}
                  onChange={event => updateNewAssetDraft({ name: event.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase text-gray-500">Сеть (system)</label>
                <input
                  className="mt-1 w-full rounded-2xl border border-gray-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  placeholder="например, ethereum"
                  value={newAssetDraft.network}
                  onChange={event => updateNewAssetDraft({ network: event.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase text-gray-500">Метка сети</label>
                <input
                  className="mt-1 w-full rounded-2xl border border-gray-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  placeholder="например, ERC-20"
                  value={newAssetDraft.networkLabel}
                  onChange={event => updateNewAssetDraft({ networkLabel: event.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase text-gray-500">Decimals</label>
                <input
                  type="number"
                  min={0}
                  className="mt-1 w-full rounded-2xl border border-gray-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  value={newAssetDraft.decimals}
                  onChange={event => updateNewAssetDraft({ decimals: event.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase text-gray-500">CoinGecko ID</label>
                <input
                  className="mt-1 w-full rounded-2xl border border-gray-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  value={newAssetDraft.coingeckoId}
                  onChange={event => updateNewAssetDraft({ coingeckoId: event.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase text-gray-500">Мин. сумма</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  className="mt-1 w-full rounded-2xl border border-gray-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  value={newAssetDraft.minAmount}
                  onChange={event => updateNewAssetDraft({ minAmount: event.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase text-gray-500">Комиссия сервиса (bps)</label>
                <input
                  type="number"
                  min={0}
                  className="mt-1 w-full rounded-2xl border border-gray-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  value={newAssetDraft.serviceFeeBps}
                  onChange={event => updateNewAssetDraft({ serviceFeeBps: event.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase text-gray-500">Комиссия сети</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  className="mt-1 w-full rounded-2xl border border-gray-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  value={newAssetDraft.networkFee}
                  onChange={event => updateNewAssetDraft({ networkFee: event.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase text-gray-500">Icon scale</label>
                <input
                  type="number"
                  min={0.1}
                  step="0.05"
                  className="mt-1 w-full rounded-2xl border border-gray-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  value={newAssetDraft.iconScale}
                  onChange={event => updateNewAssetDraft({ iconScale: event.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-gray-500">Адрес приёма</label>
              <textarea
                rows={2}
                className="mt-1 w-full rounded-2xl border border-gray-200 px-3 py-2 font-mono text-xs text-gray-900 focus:border-blue-500 focus:outline-none"
                value={newAssetDraft.depositAddress}
                onChange={event => updateNewAssetDraft({ depositAddress: event.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-gray-500">Ссылка на логотип</label>
              <input
                type="url"
                className="mt-1 w-full rounded-2xl border border-gray-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                value={newAssetDraft.image}
                onChange={event => updateNewAssetDraft({ image: event.target.value })}
              />
            </div>
            <label className="inline-flex items-center gap-2 text-sm font-semibold text-gray-700">
              <input
                type="checkbox"
                checked={newAssetDraft.active}
                onChange={event => updateNewAssetDraft({ active: event.target.checked })}
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              Сразу активировать для клиентов
            </label>
            <div>
              <button
                type="submit"
                disabled={isCreating}
                className="inline-flex items-center justify-center rounded-full bg-blue-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-400"
              >
                {isCreating ? 'Добавляем…' : 'Добавить актив'}
              </button>
            </div>
          </form>
        )}
      </div>

      {error && (
        <p className="text-sm text-red-600" role="status">
          {error}
        </p>
      )}
      {status && (
        <p className="text-sm text-green-600" role="status">
          {status}
        </p>
      )}

      {isLoading ? (
        <div className="rounded-2xl border border-gray-200 bg-gray-50 p-6 text-sm text-gray-600">
          Загружаем конфигурацию…
        </div>
      ) : (
        <div className="space-y-4">
          {assets.map(asset => {
            const draft = drafts[asset.id];
            const depositAddress = draft?.depositAddress ?? asset.depositAddress ?? '';
            const active = draft?.active ?? asset.active;
            const isDirty =
              (draft?.depositAddress !== undefined &&
                draft.depositAddress !== (asset.depositAddress ?? '')) ||
              (draft?.active !== undefined && draft.active !== asset.active);
            return (
              <div
                key={asset.id}
                className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm space-y-3"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">
                      {asset.symbol} · {asset.networkLabel}
                    </p>
                    <p className="text-xs text-gray-500">{asset.name}</p>
                  </div>
                  <span
                    className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
                      active ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {active ? 'Активен' : 'Выключен'}
                  </span>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                      Адрес приёма
                    </label>
                    <textarea
                      value={depositAddress}
                      onChange={event =>
                        handleDraftChange(asset.id, { depositAddress: event.target.value })
                      }
                      className="mt-1 w-full rounded-2xl border border-gray-200 px-3 py-2 font-mono text-xs text-gray-900 focus:border-blue-500 focus:outline-none"
                      rows={2}
                    />
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                      <span className="font-semibold">По умолчанию:</span>
                      <code className="rounded-lg bg-gray-100 px-2 py-1">
                        {asset.defaultDepositAddress}
                      </code>
                      <button
                        type="button"
                        className="text-blue-600 hover:underline"
                        onClick={() => applyDefaultAddress(asset.id)}
                      >
                        Вставить
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                      Статус сети
                    </label>
                    <div className="mt-2 flex items-center gap-3 rounded-2xl border border-gray-200 px-3 py-2">
                      <label className="inline-flex items-center gap-2 text-sm font-semibold text-gray-700">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                          checked={active}
                          onChange={event =>
                            handleDraftChange(asset.id, { active: event.target.checked })
                          }
                        />
                        Активен
                      </label>
                      <p className="text-xs text-gray-500">
                        Отключите, если сеть недоступна — пользователи не увидят её в конвертере.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  {isDirty && (
                    <button
                      type="button"
                      onClick={() => resetDraft(asset.id)}
                      className="rounded-full border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-600 hover:border-gray-300"
                    >
                      Сбросить
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleSave(asset.id)}
                    disabled={savingId === asset.id}
                    className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-400"
                  >
                    <Save className={`h-4 w-4 ${savingId === asset.id ? 'animate-spin' : ''}`} />
                    Сохранить
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
