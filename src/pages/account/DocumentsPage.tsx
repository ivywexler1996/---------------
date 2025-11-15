import { useEffect, useRef, useState } from 'react';
import { Loader2, Paperclip, Trash2, Upload } from 'lucide-react';
import { kycApi } from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import type { AccountDocument, VerificationSummary } from '../../types/account';
import { AccountSection } from './components/AccountSection';

export function DocumentsPage() {
  const { accessToken } = useAuth();
  const [kyc, setKyc] = useState<VerificationSummary | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadStatus = async () => {
    if (!accessToken) return;
    setIsLoading(true);
    setError(null);
    try {
      const status = await kycApi.getStatus(accessToken);
      setKyc(status);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Не удалось загрузить документы.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  const handleFileSelect = async (files: FileList | null) => {
    if (!files || files.length === 0 || !accessToken) return;
    setIsUploading(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await kycApi.uploadDocuments(accessToken, Array.from(files));
      setKyc(prev =>
        prev
          ? {
              ...prev,
              documents: response.documents,
              status: response.documents.length > 0 ? 'pending' : prev.status,
              updatedAt: new Date().toISOString(),
            }
          : {
              status: 'pending',
              updatedAt: new Date().toISOString(),
              documents: response.documents,
              note: null,
            }
      );
      setSuccess('Файлы успешно загружены. Мы сообщим, когда проверим документы.');
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Не удалось загрузить файлы.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDelete = async (documentId: string) => {
    if (!accessToken) return;
    setError(null);
    setSuccess(null);
    try {
      const response = await kycApi.deleteDocument(accessToken, documentId);
      setKyc(prev =>
        prev
          ? {
              ...prev,
              documents: response.documents,
              status: response.documents.length === 0 ? 'not_started' : prev.status,
              updatedAt: new Date().toISOString(),
            }
          : prev
      );
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Не удалось удалить документ.');
    }
  };

  const handleSubmit = async () => {
    if (!accessToken) return;
    setIsSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await kycApi.submitForReview(accessToken);
      setKyc(response);
      setSuccess('Документы отправлены на проверку. Мы уведомим вас о результате.');
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Не удалось отправить документы.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const documents: AccountDocument[] = kyc?.documents ?? [];
  const status = kyc?.status ?? 'not_started';
  const statusLabel: Record<string, string> = {
    not_started: 'ожидаем документы',
    pending: 'на проверке',
    approved: 'подтверждена',
    rejected: 'требует повторной загрузки',
  };

  const isReadyToSubmit = documents.length > 0 && status !== 'pending' && status !== 'approved';

  return (
    <AccountSection
      title="Обновить документы"
      description="Загрузите сканы или фотографии документов. Поддерживаем формат JPEG, PNG и PDF до 10 МБ."
    >
      <div className="rounded-2xl border border-dashed border-blue-200 bg-blue-50/40 p-6 text-center">
        <Upload className="mx-auto h-8 w-8 text-blue-600" aria-hidden />
        <p className="mt-3 text-sm text-gray-600">
          Перетащите файлы сюда или нажмите, чтобы выбрать на компьютере. Можно загрузить несколько файлов сразу.
        </p>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="mt-4 inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={isUploading}
        >
          {isUploading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Загрузка…
            </>
          ) : (
            <>
              <Paperclip className="h-4 w-4" aria-hidden /> Выбрать файлы
            </>
          )}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          hidden
          multiple
          accept="application/pdf,image/jpeg,image/png"
          onChange={event => void handleFileSelect(event.target.files)}
        />
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {success}
        </div>
      )}

      <div className="rounded-2xl border border-gray-200 bg-white p-4 text-sm text-gray-700">
        {isLoading ? (
          <div className="animate-pulse space-y-2">
            <div className="h-4 rounded-full bg-gray-200" />
            <div className="h-4 w-2/3 rounded-full bg-gray-200" />
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span>Текущий статус: </span>
            <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
              {statusLabel[status] ?? status}
            </span>
          </div>
        )}
      </div>

      <div className="space-y-3">
        {documents.length === 0 && !isLoading && (
          <div className="rounded-2xl border border-dashed border-gray-300 p-4 text-sm text-gray-600">
            Файлы ещё не загружены. Начните с загрузки паспорта или удостоверения личности.
          </div>
        )}

        {documents.map(document => (
          <div
            key={document.id}
            className="flex flex-col gap-2 rounded-2xl border border-gray-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <p className="text-sm font-semibold text-gray-900">{document.originalName}</p>
              <p className="text-xs text-gray-500">
                {document.mimeType} · {(document.size / 1024 / 1024).toFixed(2)} МБ ·{' '}
                {new Date(document.uploadedAt).toLocaleString()}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <a
                href={document.url}
                target="_blank"
                rel="noreferrer"
                className="text-sm font-semibold text-blue-600 hover:text-blue-700"
              >
                Открыть
              </a>
              <button
                type="button"
                onClick={() => void handleDelete(document.id)}
                className="inline-flex items-center gap-2 rounded-full border border-gray-200 px-3 py-1 text-sm text-gray-600 transition hover:border-red-200 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
                Удалить
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => {
            void handleSubmit();
          }}
          className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-6 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={!isReadyToSubmit || isSubmitting}
        >
          {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
          {isSubmitting ? 'Отправляем…' : 'Отправить на проверку'}
        </button>
        <p className="text-xs text-gray-500">
          Подтверждение занимает от 5 минут до 24 часов. Мы сообщим о результате в личном кабинете.
        </p>
      </div>
    </AccountSection>
  );
}
