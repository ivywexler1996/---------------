import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Check, Copy, Info, Loader2, RefreshCw, X, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { adminApi } from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import type { AdminRequestFilters, AdminRequestsEntry } from '../../types/admin';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { PillButton } from '../../components/admin/PillButton';
import { Modal } from '../../components/ui/Modal';

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Ожидает' },
  { value: 'approved', label: 'Подтверждена' },
  { value: 'rejected', label: 'Отклонена' },
  { value: 'completed', label: 'Завершена' },
  { value: 'cancelled', label: 'Отменена' },
  { value: 'failed', label: 'Ошибка' }
] as const;

const STATUS_LABEL_MAP = STATUS_OPTIONS.reduce<Record<string, string>>((acc, option) => {
  acc[option.value] = option.label;
  return acc;
}, {});

const formatDateTime = (value: string) =>
  new Date(value).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });

const formatNetworkLabel = (symbol: string, network?: string | null) =>
  network ? `${symbol} (${network})` : symbol;

export function AdminRequestsPage() {
  const { accessToken } = useAuth();
  const [entries, setEntries] = useState<AdminRequestsEntry[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>('pending');
  const [emailFilter, setEmailFilter] = useState('');
  const [fromTokenFilter, setFromTokenFilter] = useState('');
  const [toTokenFilter, setToTokenFilter] = useState('');
  const [minAmountFilter, setMinAmountFilter] = useState('');
  const [maxAmountFilter, setMaxAmountFilter] = useState('');
  const [fromDateFilter, setFromDateFilter] = useState('');
  const [toDateFilter, setToDateFilter] = useState('');
  const [appliedFilters, setAppliedFilters] = useState<AdminRequestFilters>({ status: 'pending' });
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [detailEntry, setDetailEntry] = useState<AdminRequestsEntry | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const handleCopy = useCallback(async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      window.setTimeout(() => {
        setCopiedField(current => (current === key ? null : current));
      }, 1500);
    } catch (err) {
      console.warn('[admin:requests] copy failed', err);
    }
  }, []);

  const normalizeDate = (value: string, endOfDay = false) => {
    if (!value) return undefined;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return undefined;
    if (endOfDay) {
      date.setHours(23, 59, 59, 999);
    } else {
      date.setHours(0, 0, 0, 0);
    }
    return date.toISOString();
  };

  const buildFiltersFromInputs = useCallback((): AdminRequestFilters => {
    const filters: AdminRequestFilters = {};
    if (filterStatus) {
      filters.status = filterStatus;
    }
    if (emailFilter.trim()) {
      filters.email = emailFilter.trim();
    }
    if (fromTokenFilter.trim()) {
      filters.fromToken = fromTokenFilter.trim();
    }
    if (toTokenFilter.trim()) {
      filters.toToken = toTokenFilter.trim();
    }
    if (minAmountFilter.trim()) {
      const value = Number(minAmountFilter);
      if (!Number.isNaN(value)) {
        filters.minAmount = value;
      }
    }
    if (maxAmountFilter.trim()) {
      const value = Number(maxAmountFilter);
      if (!Number.isNaN(value)) {
        filters.maxAmount = value;
      }
    }
    const fromIso = normalizeDate(fromDateFilter, false);
    if (fromIso) {
      filters.fromDate = fromIso;
    }
    const toIso = normalizeDate(toDateFilter, true);
    if (toIso) {
      filters.toDate = toIso;
    }
    return filters;
  }, [filterStatus, emailFilter, fromTokenFilter, toTokenFilter, minAmountFilter, maxAmountFilter, fromDateFilter, toDateFilter]);

  const loadRequests = useCallback(async () => {
    if (!accessToken) return;
    setIsLoading(true);
    setError(null);
    try {
      const response = await adminApi.getRequests(accessToken, appliedFilters);
      setEntries(response.requests);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Не удалось загрузить заявки.');
    } finally {
      setIsLoading(false);
    }
  }, [accessToken, appliedFilters]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const handleFilterSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAppliedFilters(buildFiltersFromInputs());
  };

  const handleResetFilters = () => {
    setEmailFilter('');
    setFromTokenFilter('');
    setToTokenFilter('');
    setMinAmountFilter('');
    setMaxAmountFilter('');
    setFromDateFilter('');
    setToDateFilter('');
    setFilterStatus('pending');
    setAppliedFilters({ status: 'pending' });
  };

  const handleStatusFilterChange = (value: string) => {
    setFilterStatus(value);
    setAppliedFilters(prev => ({
      ...prev,
      status: value || undefined
    }));
  };

  const handleStatusChange = async (requestId: string, status: string, displayId?: string) => {
    if (!accessToken) return;
    const nextLabel = STATUS_LABEL_MAP[status] ?? status;
    const confirmed = window.confirm(
      `Перевести заявку ${displayId ? `#${displayId}` : ''} в статус «${nextLabel}»?`
    );
    if (!confirmed) return;
    setUpdatingId(requestId);
    setError(null);
    try {
      await adminApi.updateRequestStatus(accessToken, requestId, { status });
      await loadRequests();
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Не удалось обновить статус заявки.');
    } finally {
      setUpdatingId(null);
    }
  };

  const formatAmount = useMemo(
    () => (value: number, currency: string) =>
      `${value.toLocaleString('ru-RU', { maximumFractionDigits: 8 })} ${currency}`,
    []
  );

  const closeDetail = () => setDetailEntry(null);

  const activeFilterDescriptions = useMemo(() => {
    const items: string[] = [];
    if (appliedFilters.status) {
      const label = STATUS_LABEL_MAP[appliedFilters.status] ?? appliedFilters.status;
      items.push(`Статус: ${label}`);
    }
    if (appliedFilters.email) {
      items.push(`Email: ${appliedFilters.email}`);
    }
    if (appliedFilters.fromToken) {
      items.push(`Отдаёт: ${appliedFilters.fromToken}`);
    }
    if (appliedFilters.toToken) {
      items.push(`Получает: ${appliedFilters.toToken}`);
    }
    if (typeof appliedFilters.minAmount === 'number' || typeof appliedFilters.maxAmount === 'number') {
      const min = appliedFilters.minAmount ?? 0;
      const max = appliedFilters.maxAmount ?? Infinity;
      items.push(`Сумма: ${min} — ${max === Infinity ? '∞' : max}`);
    }
    if (appliedFilters.fromDate || appliedFilters.toDate) {
      const from = appliedFilters.fromDate ? new Date(appliedFilters.fromDate).toLocaleDateString('ru-RU') : 'начало';
      const to = appliedFilters.toDate ? new Date(appliedFilters.toDate).toLocaleDateString('ru-RU') : 'сейчас';
      items.push(`Диапазон: ${from} — ${to}`);
    }
    return items;
  }, [appliedFilters]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Заявки</h2>
          <p className="text-sm text-gray-600">Контролируйте выполнение обменов и меняйте статусы при необходимости.</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            className="rounded-full border border-gray-200 px-3 py-2 text-sm text-gray-700 focus:border-blue-500 focus:outline-none"
            value={filterStatus}
            onChange={event => handleStatusFilterChange(event.target.value)}
          >
            <option value="">Все статусы</option>
            {STATUS_OPTIONS.map(status => (
              <option key={status.value} value={status.value}>
                {status.label}
              </option>
            ))}
          </select>
          <PillButton onClick={() => void loadRequests()} disabled={isLoading}>
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} aria-hidden />
            Обновить
          </PillButton>
        </div>
      </div>

      <form
        onSubmit={handleFilterSubmit}
        className="grid gap-4 rounded-2xl border border-gray-200 bg-gray-50/80 p-4 md:grid-cols-2 lg:grid-cols-4"
      >
        <div className="flex flex-col gap-1">
          <label className="text-xs font-semibold uppercase text-gray-500">Email</label>
          <input
            type="email"
            value={emailFilter}
            onChange={event => setEmailFilter(event.target.value)}
            className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
            placeholder="client@example.com"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-semibold uppercase text-gray-500">Отдаёт</label>
          <input
            type="text"
            value={fromTokenFilter}
            onChange={event => setFromTokenFilter(event.target.value.toUpperCase())}
            className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
            placeholder="BTC"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-semibold uppercase text-gray-500">Получает</label>
          <input
            type="text"
            value={toTokenFilter}
            onChange={event => setToTokenFilter(event.target.value.toUpperCase())}
            className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
            placeholder="USDT"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-semibold uppercase text-gray-500">Мин. сумма</label>
          <input
            type="number"
            min={0}
            step="any"
            value={minAmountFilter}
            onChange={event => setMinAmountFilter(event.target.value)}
            className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
            placeholder="0.1"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-semibold uppercase text-gray-500">Макс. сумма</label>
          <input
            type="number"
            min={0}
            step="any"
            value={maxAmountFilter}
            onChange={event => setMaxAmountFilter(event.target.value)}
            className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
            placeholder="5.0"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-semibold uppercase text-gray-500">Дата с</label>
          <input
            type="date"
            value={fromDateFilter}
            onChange={event => setFromDateFilter(event.target.value)}
            className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-semibold uppercase text-gray-500">Дата по</label>
          <input
            type="date"
            value={toDateFilter}
            onChange={event => setToDateFilter(event.target.value)}
            className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
          />
        </div>
        <div className="flex items-end gap-2">
          <button
            type="submit"
            className="flex-1 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
          >
            Применить
          </button>
          <button
            type="button"
            onClick={handleResetFilters}
            className="rounded-full border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 transition hover:border-gray-300"
          >
            Сбросить
          </button>
        </div>
      </form>

      {activeFilterDescriptions.length > 0 && (
        <div className="rounded-2xl bg-blue-50/60 p-3 text-xs text-blue-800">
          <p className="font-semibold uppercase tracking-wide text-blue-600">Активные фильтры</p>
          <ul className="mt-1 list-disc pl-5">
            {activeFilterDescriptions.map(item => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {error && (
        <p className="text-xs text-red-600" role="status">
          {error}
        </p>
      )}

      {isLoading && (
        <div className="rounded-2xl border border-gray-200 bg-gray-50 p-6 text-sm text-gray-600">
          Загружаем данные…
        </div>
      )}

      {!isLoading && entries.length === 0 && !error && (
        <div className="rounded-2xl border border-dashed border-gray-300 p-6 text-sm text-gray-600">
          Нет заявок в выбранном статусе.
        </div>
      )}

      <div className="space-y-4">
        {entries.map(({ request, user }) => {
          const userName = (user?.name?.trim() || request.full_name)?.trim();
          const userId = user?.id ?? null;
          const amountFrom = formatAmount(request.from_amount, request.from_token);
          const amountTo = formatAmount(request.to_amount, request.to_token);
          const fromLabel = formatNetworkLabel(request.from_token, request.from_network);
          const toLabel = formatNetworkLabel(request.to_token, request.to_network);
          const comment = request.comments?.trim();

          return (
            <div key={request.id} className="space-y-4 rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                    <span className="font-mono">#{request.id}</span>
                    <button
                      type="button"
                      onClick={() => void handleCopy(request.id, `req-${request.id}`)}
                      className="rounded-full border border-gray-200 p-1 text-gray-500 transition hover:border-gray-300 hover:text-gray-700"
                      aria-label="Скопировать ID заявки"
                    >
                      {copiedField === `req-${request.id}` ? (
                        <Check className="h-3.5 w-3.5" aria-hidden />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden />
                      )}
                    </button>
                  </div>
                  <p className="text-xs text-gray-500">Создана {formatDateTime(request.createdAt)}</p>
                </div>
                <div className="flex flex-col gap-2 text-sm text-gray-700 md:items-end">
                  <StatusBadge status={request.status} />
                  <div className="flex flex-wrap items-baseline gap-1 text-base font-semibold text-gray-900">
                    <span>{amountFrom}</span>
                    <span className="text-xs text-gray-500">{fromLabel}</span>
                    <span className="text-gray-400">→</span>
                    <span>{amountTo}</span>
                    <span className="text-xs text-gray-500">{toLabel}</span>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,0.9fr)]">
                <div className="rounded-2xl bg-gray-50/70 p-4 text-sm text-gray-700">
                  <p className="text-xs uppercase tracking-wide text-gray-500">Клиент</p>
                  <div className="mt-1 space-y-1">
                    <p className="font-semibold text-gray-900">{userName}</p>
                    <p>{request.email}</p>
                    {request.phone && <p>{request.phone}</p>}
                    {request.telegram && <p>{request.telegram}</p>}
                    {userId && (
                      <p className="flex items-center gap-2 text-xs text-gray-500">
                        ID: <span className="font-mono text-gray-900">{userId}</span>
                        <button
                          type="button"
                          onClick={() => void handleCopy(userId, `user-${userId}`)}
                          className="rounded-full border border-gray-200 p-1 text-gray-500 transition hover:border-gray-300 hover:text-gray-700"
                          aria-label="Скопировать ID пользователя"
                        >
                          {copiedField === `user-${userId}` ? (
                            <Check className="h-3.5 w-3.5" aria-hidden />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden />
                          )}
                        </button>
                      </p>
                    )}
                  </div>
                  {userId && (
                    <Link
                      to={`/admin/users?userId=${userId}`}
                      className="mt-3 inline-flex items-center gap-2 rounded-full border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 transition hover:border-blue-200 hover:text-blue-700"
                    >
                      <UserRound className="h-3.5 w-3.5" aria-hidden />
                      Открыть пользователя
                    </Link>
                  )}
                </div>

                <div className="rounded-2xl bg-gray-50/70 p-4 text-sm text-gray-700">
                  <p className="text-xs uppercase tracking-wide text-gray-500">Реквизиты</p>
                  <div className="mt-2 space-y-3">
                    <div>
                      <p className="text-xs text-gray-500">Отправитель</p>
                      <div className="flex items-center gap-2 break-all font-mono text-xs text-gray-900">
                        {request.wallet_address}
                        <button
                          type="button"
                          onClick={() => void handleCopy(request.wallet_address, `from-${request.id}`)}
                          className="rounded-full border border-gray-200 p-1 text-gray-500 transition hover:border-gray-300 hover:text-gray-700"
                          aria-label="Скопировать адрес отправителя"
                        >
                          {copiedField === `from-${request.id}` ? (
                            <Check className="h-3.5 w-3.5" aria-hidden />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden />
                          )}
                        </button>
                      </div>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Получатель</p>
                      <div className="flex items-center gap-2 break-all font-mono text-xs text-gray-900">
                        {request.payment_address}
                        <button
                          type="button"
                          onClick={() => void handleCopy(request.payment_address, `to-${request.id}`)}
                          className="rounded-full border border-gray-200 p-1 text-gray-500 transition hover:border-gray-300 hover:text-gray-700"
                          aria-label="Скопировать адрес получателя"
                        >
                          {copiedField === `to-${request.id}` ? (
                            <Check className="h-3.5 w-3.5" aria-hidden />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-gray-50/70 p-4 text-sm text-gray-700">
                  <p className="text-xs uppercase tracking-wide text-gray-500">Комментарий клиента</p>
                  <p className="mt-2 min-h-[64px] rounded-2xl bg-white/80 px-3 py-2 text-gray-900">
                    {comment || '—'}
                  </p>
                  <p className="mt-3 text-xs text-gray-500">
                    Курс зафиксирован до {request.quote_expires_at ? formatDateTime(request.quote_expires_at) : '—'}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-3">
                <select
                  className="w-full rounded-full border border-gray-200 px-3 py-2 text-sm text-gray-700 focus:border-blue-500 focus:outline-none md:max-w-xs"
                  value={request.status}
                  onChange={event => void handleStatusChange(request.id, event.target.value, request.id)}
                  disabled={updatingId === request.id}
                >
                  {STATUS_OPTIONS.map(status => (
                    <option key={status.value} value={status.value}>
                      {status.label}
                    </option>
                  ))}
                </select>
                {updatingId === request.id && (
                  <span className="inline-flex items-center gap-2 text-xs text-gray-500">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                    Сохраняем…
                  </span>
                )}
                <div className="flex flex-1 flex-wrap items-center gap-2 md:justify-end">
                  <button
                    type="button"
                    onClick={() => setDetailEntry({ request, user })}
                    className="inline-flex items-center gap-2 rounded-full border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition hover:border-blue-200 hover:text-blue-700"
                  >
                    <Info className="h-4 w-4" aria-hidden />
                    Подробнее
                  </button>
                  {userId && (
                    <Link
                      to={`/admin/users?userId=${userId}`}
                      className="inline-flex items-center gap-2 rounded-full border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition hover:border-blue-200 hover:text-blue-700"
                    >
                      <UserRound className="h-4 w-4" aria-hidden />
                      Пользователь
                    </Link>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {detailEntry && (
        <Modal
          isOpen={Boolean(detailEntry)}
          onClose={closeDetail}
          labelledBy="request-detail-title"
          className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
        >
          <div className="space-y-6 pr-2">
              <div className="flex flex-col gap-3 border-b border-gray-100 pb-4">
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div className="min-w-0">
                    <h3
                      id="request-detail-title"
                      className="text-lg font-semibold text-gray-900 truncate"
                    >
                      Заявка #{detailEntry.request.id}
                    </h3>
                    <p className="text-xs text-gray-500">
                      Создана {formatDateTime(detailEntry.request.createdAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <StatusBadge status={detailEntry.request.status} />
                    <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                      {detailEntry.user ? 'Авторизованный клиент' : 'Гость'}
                    </span>
                    <button
                      type="button"
                      onClick={closeDetail}
                      className="rounded-full border border-gray-200 p-2 text-gray-500 transition hover:border-gray-300 hover:text-gray-700"
                      aria-label="Закрыть"
                    >
                      <X className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                </div>

                {detailEntry.request.comments && (
                  <div className="rounded-2xl bg-gray-50 p-3 text-sm text-gray-700">
                    <p className="font-semibold text-gray-900">Комментарий клиента</p>
                    <p className="mt-1 whitespace-pre-wrap">{detailEntry.request.comments}</p>
                  </div>
                )}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <DetailCard title="Данные клиента">
                  <DetailRow label="Имя" value={detailEntry.request.full_name} />
                  <DetailRow label="Email" value={detailEntry.request.email} />
                  <DetailRow label="ID пользователя" value={detailEntry.user?.id ?? '—'} />
                  <DetailRow label="Телефон" value={detailEntry.request.phone} />
                  <DetailRow label="Telegram" value={detailEntry.request.telegram ?? '—'} />
                </DetailCard>

                <DetailCard title="Конвертация">
                  <DetailRow
                    label="Отдаёт"
                    value={formatAmount(detailEntry.request.from_amount, detailEntry.request.from_token)}
                  />
                  <DetailRow
                    label="Сеть отправки"
                    value={detailEntry.request.from_network ?? '—'}
                  />
                  <DetailRow
                    label="Получает"
                    value={formatAmount(detailEntry.request.to_amount, detailEntry.request.to_token)}
                  />
                  <DetailRow label="Сеть получения" value={detailEntry.request.to_network ?? '—'} />
                </DetailCard>

                <DetailCard title="Финансовые параметры">
                  <DetailRow
                    label="Фиксированный курс"
                    value={detailEntry.request.rate ? detailEntry.request.rate.toLocaleString('ru-RU') : '—'}
                  />
                  <DetailRow
                    label="Комиссия сервиса"
                    value={detailEntry.request.service_fee != null ? `${detailEntry.request.service_fee} ${detailEntry.request.to_token}` : '—'}
                  />
                  <DetailRow
                    label="Комиссия сети"
                    value={detailEntry.request.network_fee != null ? `${detailEntry.request.network_fee} ${detailEntry.request.to_token}` : '—'}
                  />
                  <DetailRow
                    label="Курс истекает"
                    value={detailEntry.request.quote_expires_at ? new Date(detailEntry.request.quote_expires_at).toLocaleString() : '—'}
                  />
                </DetailCard>

                <DetailCard title="Реквизиты">
                  <DetailRow label="Отправитель" value={detailEntry.request.wallet_address} />
                  <DetailRow label="Получатель" value={detailEntry.request.payment_address} />
                </DetailCard>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={closeDetail}
                  className="rounded-full border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition hover:border-gray-300 hover:text-gray-900"
                >
                  Закрыть
                </button>
              </div>
            </div>
        </Modal>
      )}
    </div>
  );
}

function DetailCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
      <h4 className="text-sm font-semibold text-gray-900">{title}</h4>
      <dl className="mt-3 space-y-2 text-sm text-gray-600">{children}</dl>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  const displayValue =
    value === null || value === undefined || value === '' ? '—' : value;

  return (
    <div className="flex flex-col">
      <dt className="text-xs uppercase tracking-wide text-gray-400">{label}</dt>
      <dd className="text-sm text-gray-700 break-words">{displayValue}</dd>
    </div>
  );
}
