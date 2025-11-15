import { useEffect, useMemo, useState } from 'react';
import { Check, Eye, Flag, Loader2 } from 'lucide-react';
import { adminApi } from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import type { AdminKycEntry } from '../../types/admin';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { PillButton } from '../../components/admin/PillButton';

const STATUS_FILTERS = [
  { label: 'Все', value: 'all' },
  { label: 'Ожидают', value: 'pending' },
  { label: 'Утвержденные', value: 'approved' },
  { label: 'Отклоненные', value: 'rejected' },
  { label: 'Не начаты', value: 'not_started' }
] as const;

export function AdminKycPage() {
  const { accessToken } = useAuth();
  const [entries, setEntries] = useState<AdminKycEntry[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [activeUserId, setActiveUserId] = useState<string | null>(null);
  const [selectedStatus, setSelectedStatus] = useState<(typeof STATUS_FILTERS)[number]['value']>('pending');

  const loadEntries = async (status: (typeof STATUS_FILTERS)[number]['value'] = selectedStatus) => {
    if (!accessToken) return;
    setIsLoading(true);
    setError(null);
    try {
      const response = await adminApi.getKycEntries(accessToken, {
        status: status === 'all' ? undefined : status
      });
      setEntries(response.entries);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Не удалось загрузить заявки на верификацию.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadEntries(selectedStatus);
  }, [accessToken, selectedStatus]);

  const handleDecision = async (
    userId: string,
    status: 'approved' | 'rejected',
    meta: { email: string; name?: string | null }
  ) => {
    if (!accessToken) return;
    const note = notes[userId]?.trim();
    if (status === 'rejected' && !note) {
      window.alert('Укажите причину отказа в комментарии, чтобы клиент понял дальнейшие шаги.');
      return;
    }
    const actionLabel = status === 'approved' ? 'утвердить' : 'отклонить';
    const confirmed = window.confirm(
      `Вы уверены, что хотите ${actionLabel} верификацию для ${meta.name ?? meta.email}?`
    );
    if (!confirmed) {
      return;
    }
    setActiveUserId(userId);
    setError(null);
    try {
      await adminApi.updateKycStatus(accessToken, userId, {
        status,
        note: note || undefined
      });
      setNotes(prev => {
        const next = { ...prev };
        delete next[userId];
        return next;
      });
      await loadEntries(selectedStatus);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Не удалось обновить статус KYC.');
    } finally {
      setActiveUserId(null);
    }
  };

  const hasEntries = useMemo(() => entries.length > 0, [entries.length]);

  const statusHint = useMemo(() => {
    switch (selectedStatus) {
      case 'pending':
        return 'Проверьте документы и примите решение.';
      case 'approved':
        return 'Эти пользователи уже успешно прошли верификацию.';
      case 'rejected':
        return 'Проверьте причины отказа и при необходимости свяжитесь с клиентом.';
      case 'not_started':
        return 'Пользователи ещё не отправили документы или не начали процесс.';
      default:
        return 'Просматривайте и управляйте запросами KYC любого статуса.';
    }
  }, [selectedStatus]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Запросы KYC</h2>
          <p className="text-sm text-gray-600">{statusHint}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-2">
            {STATUS_FILTERS.map(filter => {
              const isActive = filter.value === selectedStatus;
              return (
                <PillButton
                  key={filter.value}
                  active={isActive}
                  aria-pressed={isActive}
                  onClick={() => setSelectedStatus(filter.value)}
                >
                  {filter.label}
                </PillButton>
              );
            })}
          </div>
          <PillButton onClick={() => void loadEntries(selectedStatus)} disabled={isLoading}>
            {isLoading ? 'Обновляем…' : 'Обновить'}
          </PillButton>
        </div>
      </div>

      {error && (
        <p className="text-xs text-red-600" role="status">
          {error}
        </p>
      )}

      {isLoading && (
        <div className="rounded-2xl border border-gray-200 bg-gray-50 p-6 text-sm text-gray-600">
          Загружаем список заявок…
        </div>
      )}

      {!isLoading && !hasEntries && !error && (
        <div className="rounded-2xl border border-dashed border-gray-300 p-6 text-sm text-gray-600">
          {selectedStatus === 'all'
            ? 'Запросов на верификацию пока нет.'
            : 'Запросов с выбранным статусом пока нет.'}
        </div>
      )}

      <div className="space-y-4">
        {entries.map(entry => (
          <div key={entry.user.id} className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-gray-900">{entry.user.name ?? entry.user.email}</p>
                <p className="text-xs text-gray-500">{entry.user.email}</p>
                <p className="text-xs text-gray-500">
                  Заявка обновлена {new Date(entry.verification.updatedAt).toLocaleString()}
                </p>
                <div className="mt-2">
                  <StatusBadge status={entry.verification.status} />
                </div>
              </div>
              <div className="flex gap-2">
                <a
                  href={`mailto:${entry.user.email}`}
                  className="inline-flex items-center rounded-full border border-gray-200 px-3 py-1 text-xs text-gray-600 transition hover:border-blue-200 hover:text-blue-700"
                >
                  Связаться
                </a>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {entry.documents.map(document => (
                <a
                  key={document.id}
                  href={document.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
                >
                  <span className="flex items-center gap-2">
                    <Eye className="h-4 w-4" aria-hidden />
                    {document.originalName}
                  </span>
                  <span>
                    {(document.size / 1024 / 1024).toFixed(2)} МБ
                  </span>
                </a>
              ))}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <textarea
                className="w-full rounded-2xl border border-gray-200 px-3 py-2 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500 sm:max-w-sm"
                placeholder="Комментарий для пользователя (необязательно)"
                value={notes[entry.user.id] ?? ''}
                onChange={event =>
                  setNotes(prev => ({
                    ...prev,
                    [entry.user.id]: event.target.value
                  }))
                }
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void handleDecision(entry.user.id, 'rejected', {
                      email: entry.user.email,
                      name: entry.user.name
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-full border border-gray-200 px-4 py-2 text-sm font-semibold text-red-600 transition hover:border-red-200"
                  disabled={activeUserId === entry.user.id}
                >
                  {activeUserId === entry.user.id ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Flag className="h-4 w-4" aria-hidden />}Отказать
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleDecision(entry.user.id, 'approved', {
                      email: entry.user.email,
                      name: entry.user.name
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={activeUserId === entry.user.id}
                >
                  {activeUserId === entry.user.id ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />}Утвердить
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
