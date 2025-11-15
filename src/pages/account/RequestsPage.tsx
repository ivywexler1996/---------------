import { useEffect, useState } from 'react';
import { exchangeApi } from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import type { ExchangeRequestSummary } from '../../types/account';
import { AccountSection } from './components/AccountSection';

const STATUS_LABELS: Record<string, string> = {
  pending: 'В обработке',
  completed: 'Выполнена',
  cancelled: 'Отменена',
  failed: 'Ошибка',
};

const formatStatus = (status: string) => STATUS_LABELS[status] ?? status;

export function RequestsPage() {
  const { accessToken } = useAuth();
  const [requests, setRequests] = useState<ExchangeRequestSummary[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadRequests = async () => {
    if (!accessToken) return;
    setIsLoading(true);
    setError(null);
    try {
      const response = await exchangeApi.listMine(accessToken);
      setRequests(response.requests);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Не удалось загрузить заявки.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadRequests();
  }, [accessToken]);

  const hasRequests = requests.length > 0;

  return (
    <AccountSection
      title="Мои заявки"
      description="Следите за статусом обменов, созданных в AstrumBit."
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-gray-600">
          Заявки, оформленные после входа в личный кабинет, автоматически привязываются к вашему аккаунту.
        </p>
        <button
          type="button"
          onClick={() => loadRequests()}
          className="inline-flex items-center rounded-full border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 hover:text-gray-900 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={isLoading}
        >
          {isLoading ? 'Обновляем…' : 'Обновить'}
        </button>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
          {error}
        </div>
      )}

      {!hasRequests && !isLoading && !error && (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-6 text-sm text-gray-600">
          Вы ещё не оформляли заявки после входа в аккаунт. Создайте обмен, чтобы увидеть его здесь.
        </div>
      )}

      {hasRequests && (
        <div className="overflow-hidden rounded-2xl border border-gray-200">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr className="text-left text-xs uppercase tracking-wide text-gray-500">
                <th className="px-4 py-3 font-semibold">Дата</th>
                <th className="px-4 py-3 font-semibold">Из</th>
                <th className="px-4 py-3 font-semibold">В</th>
                <th className="px-4 py-3 font-semibold">Статус</th>
                <th className="px-4 py-3 font-semibold">Сумма</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {requests.map(request => (
                <tr key={request.id}>
                  <td className="whitespace-nowrap px-4 py-3 text-gray-700">
                    {new Date(request.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    <div className="font-semibold text-gray-900">{request.from_token}</div>
                    <div className="text-xs text-gray-500">{request.from_network ?? '—'}</div>
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    <div className="font-semibold text-gray-900">{request.to_token}</div>
                    <div className="text-xs text-gray-500">{request.to_network ?? '—'}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                      {formatStatus(request.status)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    <div className="font-semibold text-gray-900">{request.from_amount.toLocaleString()} {request.from_token}</div>
                    <div className="text-xs text-gray-500">Получите ≈ {request.to_amount.toLocaleString()} {request.to_token}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AccountSection>
  );
}
