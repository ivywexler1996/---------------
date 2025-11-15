import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock3, Loader2, UploadCloud } from 'lucide-react';
import { kycApi } from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import type { VerificationSummary } from '../../types/account';
import { AccountSection } from './components/AccountSection';

const STEPS = [
  {
    icon: UploadCloud,
    title: 'Загрузка документов',
    description: 'Паспорт, подтверждение адреса и дополнительные файлы при необходимости.',
  },
  {
    icon: Clock3,
    title: 'Проверка службы комплаенса',
    description: 'От 5 минут до 24 часов в зависимости от загруженности.',
  },
  {
    icon: CheckCircle2,
    title: 'Завершение проверки',
    description: 'После подтверждения откроются расширенные лимиты и новые функции.',
  },
] as const;

const STATUS_MESSAGES: Record<VerificationSummary['status'], string> = {
  not_started: 'Загрузите документы, чтобы начать проверку.',
  pending: 'Документы отправлены на проверку. Обычно это занимает до 24 часов.',
  approved: 'Поздравляем! Документы подтверждены, расширенные лимиты активированы.',
  rejected: 'Проверка не пройдена. Обновите документы и отправьте повторно.',
};

export function VerificationPage() {
  const { accessToken } = useAuth();
  const [summary, setSummary] = useState<VerificationSummary | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    if (!accessToken) return;
    setIsLoading(true);
    setError(null);
    try {
      const status = await kycApi.getStatus(accessToken);
      setSummary(status);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Не удалось получить статус.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  const currentStep = useMemo(() => {
    const status = summary?.status ?? 'not_started';
    switch (status) {
      case 'not_started':
        return 0;
      case 'pending':
        return 1;
      case 'approved':
        return 2;
      case 'rejected':
        return 0;
      default:
        return 0;
    }
  }, [summary?.status]);

  const statusMessage = summary ? STATUS_MESSAGES[summary.status] : STATUS_MESSAGES.not_started;

  return (
    <AccountSection
      title="Верификация"
      description="Следите за статусом проверки документов и узнавайте о необходимых действиях."
    >
      <div className="flex items-center justify-between gap-3">
        <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-4 text-sm text-blue-900">
          {isLoading ? (
            <span className="inline-flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Загружаем статус…
            </span>
          ) : (
            <>
              Текущий статус: <span className="font-semibold">{statusMessage}</span>
              {summary?.updatedAt && (
                <span className="block text-xs text-blue-800/70">
                  Обновлено {new Date(summary.updatedAt).toLocaleString()}
                </span>
              )}
            </>
          )}
        </div>
        <button
          type="button"
          onClick={() => refresh()}
          className="inline-flex items-center rounded-full border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition hover:border-gray-300 hover:text-gray-900 disabled:cursor-not-allowed disabled:opacity-60"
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

      <div className="grid gap-4 md:grid-cols-3">
        {STEPS.map((step, index) => (
          <div
            key={step.title}
            className={`rounded-2xl border p-4 text-center shadow-sm ${
              index <= currentStep ? 'border-blue-200 bg-white' : 'border-gray-200 bg-white'
            }`}
          >
            <div
              className={`mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full ${
                index <= currentStep ? 'bg-blue-600/10' : 'bg-gray-100'
              }`}
            >
              <step.icon className={`h-6 w-6 ${index <= currentStep ? 'text-blue-600' : 'text-gray-400'}`} aria-hidden />
            </div>
            <h3 className="text-base font-semibold text-gray-900">{step.title}</h3>
            <p className="mt-2 text-sm text-gray-600">{step.description}</p>
          </div>
        ))}
      </div>

      {summary?.note && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Комментарий комплаенс-команды: {summary.note}
        </div>
      )}
    </AccountSection>
  );
}
