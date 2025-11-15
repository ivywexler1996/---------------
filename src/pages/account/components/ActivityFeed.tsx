import type { AccountActivity } from '../../../types/account';

const KIND_STYLES: Record<string, string> = {
  auth: 'bg-blue-100 text-blue-800',
  profile: 'bg-purple-100 text-purple-800',
  security: 'bg-amber-100 text-amber-700',
  kyc: 'bg-emerald-100 text-emerald-800',
  request: 'bg-slate-100 text-slate-800',
};

const KIND_LABELS: Record<string, string> = {
  auth: 'Авторизация',
  profile: 'Профиль',
  security: 'Безопасность',
  kyc: 'Верификация',
  request: 'Заявки',
};

interface ActivityFeedProps {
  items: AccountActivity[];
  compact?: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
  isLoadingMore?: boolean;
  emptyMessage?: string;
}

export function ActivityFeed({
  items,
  compact = false,
  hasMore,
  onLoadMore,
  isLoadingMore,
  emptyMessage
}: ActivityFeedProps) {
  if (items.length === 0 && emptyMessage) {
    return (
      <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-4 text-sm text-gray-600">
        {emptyMessage}
      </div>
    );
  }

  return (
    <>
      <div className="space-y-3">
        {items.map(activity => {
          const { title, meta } = formatActivity(activity);
          const badgeClass = KIND_STYLES[activity.kind] ?? 'bg-slate-100 text-slate-800';
          const badgeLabel = KIND_LABELS[activity.kind] ?? activity.kind;
          return (
            <div
              key={activity.id}
              className={`flex flex-col gap-2 rounded-2xl border border-gray-200 bg-white ${compact ? 'p-3' : 'p-4'} sm:flex-row sm:items-center sm:justify-between`}
            >
              <div>
                <p className="text-sm font-semibold text-gray-900">{title}</p>
                <p className="text-xs text-gray-500">{meta}</p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                <span className={`inline-flex items-center justify-center rounded-full px-3 py-1 text-xs font-semibold ${badgeClass}`}>
                  {badgeLabel}
                </span>
                <span className="text-xs text-gray-500">
                  {new Date(activity.createdAt).toLocaleString()}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {hasMore && onLoadMore && (
        <div className="pt-2">
          <button
            type="button"
            onClick={onLoadMore}
            className="inline-flex items-center rounded-full border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition hover:border-gray-300 hover:text-gray-900 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isLoadingMore}
          >
            {isLoadingMore ? 'Загружаем…' : 'Показать ещё'}
          </button>
        </div>
      )}
    </>
  );
}

const formatActivity = (activity: AccountActivity) => {
  switch (activity.action) {
    case 'account_created':
      return {
        title: 'Аккаунт создан',
        meta: 'Регистрация прошла успешно.',
      };
    case 'login_success':
      return {
        title: 'Успешный вход',
        meta: buildMeta(activity, 'Авторизация выполнена'),
      };
    case 'logout':
      return {
        title: 'Выход из аккаунта',
        meta: buildMeta(activity, 'Сессия завершена'),
      };
    case 'profile_updated':
      return {
        title: 'Профиль обновлён',
        meta: describeChanges(activity.metadata),
      };
    case 'avatar_updated':
      return {
        title: 'Аватар обновлён',
        meta: buildMeta(activity, 'Загружено новое изображение'),
      };
    case 'avatar_deleted':
      return {
        title: 'Аватар удалён',
        meta: 'Текущее изображение профиля сброшено.',
      };
    case 'password_changed':
      return {
        title: 'Пароль обновлён',
        meta: buildMeta(activity, 'Все активные сессии завершены'),
      };
    case 'sessions_revoked':
      return {
        title: 'Сеансы завершены',
        meta: buildMeta(
          activity,
          activity.metadata && (activity.metadata as { preservedCurrent?: boolean }).preservedCurrent
            ? 'Завершены все, кроме текущего'
            : 'Все сеансы завершены'
        ),
      };
    case 'session_revoked':
      return {
        title: 'Сеанс завершён',
        meta: buildMeta(activity, 'Вы завершили подключение на другом устройстве'),
      };
    case 'documents_uploaded':
      return {
        title: 'Документы загружены',
        meta: buildMeta(activity, `Файлов: ${(activity.metadata as { count?: number })?.count ?? 0}`),
      };
    case 'document_deleted':
      return {
        title: 'Документ удалён',
        meta: 'Файл удалён из профиля.',
      };
    case 'verification_status_updated':
      return {
        title: 'Статус верификации обновлён',
        meta: `Новый статус: ${(activity.metadata as { status?: string })?.status ?? '—'}`,
      };
    case 'exchange_request_created':
      return {
        title: 'Создана заявка на обмен',
        meta: describeRequest(activity.metadata),
      };
    case 'preferences_updated':
      return {
        title: 'Настройки обновлены',
        meta: 'Изменены предпочтения уведомлений и приватности.',
      };
    default:
      return {
        title: activity.action,
        meta: buildMeta(activity),
      };
  }
};

const buildMeta = (activity: AccountActivity, fallback?: string) => {
  const parts: string[] = [];
  if (fallback) parts.push(fallback);
  if (activity.ipAddress) parts.push(activity.ipAddress);
  if (activity.userAgent) parts.push(activity.userAgent);
  return parts.length > 0 ? parts.join(' · ') : 'Детали отсутствуют';
};

const describeChanges = (metadata?: Record<string, unknown> | null) => {
  const changed = Array.isArray((metadata as { changed?: string[] })?.changed)
    ? ((metadata as { changed?: string[] }).changed as string[])
    : [];
  if (!changed.length) return 'Изменены данные профиля.';
  return `Обновлены: ${changed.join(', ')}.`;
};

const describeRequest = (metadata?: Record<string, unknown> | null) => {
  if (!metadata) return 'Подробности заявки недоступны.';
  const from = (metadata as { from?: string })?.from;
  const to = (metadata as { to?: string })?.to;
  const amount = (metadata as { amount?: number })?.amount;
  return [
    from && to ? `${from} → ${to}` : null,
    typeof amount === 'number' ? `Сумма: ${amount}` : null,
  ]
    .filter(Boolean)
    .join(' · ') || 'Создана новая заявка.';
};
