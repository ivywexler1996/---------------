import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  Activity,
  Clock3,
  FileText,
  Mail,
  MonitorSmartphone,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserRound,
  X
} from 'lucide-react';
import { adminApi } from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import type { AuthUser } from '../../types/auth';
import type { AdminUserSummary } from '../../types/admin';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { PillButton } from '../../components/admin/PillButton';
import { ActivityFeed } from '../account/components/ActivityFeed';
import { useSearchParams } from 'react-router-dom';
import { Modal } from '../../components/ui/Modal';

export function AdminUsersPage() {
  const { accessToken, user: currentUser } = useAuth();
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<AuthUser | null>(null);
  const [summary, setSummary] = useState<AdminUserSummary | null>(null);
  const [isSummaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [isActionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadUsers = useCallback(async (queryOverride?: string) => {
    if (!accessToken) return [] as AuthUser[];
    setIsLoading(true);
    setError(null);
    const effectiveQuery = queryOverride ?? query;
    try {
      const response = await adminApi.getUsers(accessToken, {
        query: effectiveQuery.trim() || undefined
      });
      setUsers(response.users);
      return response.users;
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Не удалось загрузить пользователей.');
      return [];
    } finally {
      setIsLoading(false);
    }
  }, [accessToken, query]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleSearch = (event: FormEvent) => {
    event.preventDefault();
    void loadUsers();
  };

  const handleOpenSummary = useCallback(async (user: AuthUser) => {
    if (!accessToken) return;
    setSelectedUser(user);
    setSummary(null);
    setSummaryError(null);
    setSummaryLoading(true);
    try {
      const response = await adminApi.getUserSummary(accessToken, user.id);
      setSummary(response);
    } catch (err) {
      console.error(err);
      setSummaryError(err instanceof Error ? err.message : 'Не удалось загрузить карточку пользователя.');
    } finally {
      setSummaryLoading(false);
    }
  }, [accessToken]);

  const applyUserUpdate = useCallback((nextUser: AuthUser) => {
    setUsers(prev => prev.map(entry => (entry.id === nextUser.id ? nextUser : entry)));
    setSelectedUser(prev => (prev && prev.id === nextUser.id ? nextUser : prev));
    setSummary(prev => (prev ? { ...prev, user: nextUser } : prev));
    setActionError(null);
  }, []);

  const [searchParams] = useSearchParams();

  useEffect(() => {
    const userIdParam = searchParams.get('userId');
    if (!accessToken || !userIdParam) return;
    setQuery(userIdParam);
    void (async () => {
      const fetched = await loadUsers(userIdParam);
      const match = fetched.find(entry => entry.id === userIdParam);
      if (match) {
        await handleOpenSummary(match);
      }
    })();
  }, [accessToken, handleOpenSummary, loadUsers, searchParams]);

  const handleCloseSummary = () => {
    setSelectedUser(null);
    setSummary(null);
    setSummaryError(null);
    setActionError(null);
  };

  const handleBanUser = useCallback(async (user: AuthUser) => {
    if (user.id === currentUser?.id) {
      setActionError('Нельзя заблокировать собственный аккаунт.');
      return;
    }
    if (!accessToken) return;
    const reason = window.prompt('Укажите причину блокировки (необязательно)') ?? '';
    setActionLoading(true);
    setActionError(null);
    try {
      const response = await adminApi.banUser(accessToken, user.id, {
        reason: reason.trim() || undefined
      });
      applyUserUpdate(response.user);
    } catch (err) {
      console.error(err);
      setActionError(err instanceof Error ? err.message : 'Не удалось заблокировать пользователя.');
    } finally {
      setActionLoading(false);
    }
  }, [accessToken, applyUserUpdate, currentUser?.id]);

  const handleUnbanUser = useCallback(async (user: AuthUser) => {
    if (user.id === currentUser?.id) {
      setActionError('Нельзя разблокировать собственный аккаунт этим действием.');
      return;
    }
    if (!accessToken) return;
    setActionLoading(true);
    setActionError(null);
    try {
      const response = await adminApi.unbanUser(accessToken, user.id);
      applyUserUpdate(response.user);
    } catch (err) {
      console.error(err);
      setActionError(err instanceof Error ? err.message : 'Не удалось разблокировать пользователя.');
    } finally {
      setActionLoading(false);
    }
  }, [accessToken, applyUserUpdate, currentUser?.id]);

  const handleDeleteUser = useCallback(async (user: AuthUser) => {
    if (user.id === currentUser?.id) {
      setActionError('Нельзя удалить собственный аккаунт из админки.');
      return;
    }
    if (!accessToken) return;
    const confirmed = window.confirm('Удалить пользователя? Действие нельзя отменить.');
    if (!confirmed) {
      return;
    }
    setActionLoading(true);
    setActionError(null);
    try {
      await adminApi.deleteUser(accessToken, user.id);
      setUsers(prev => prev.filter(entry => entry.id !== user.id));
      if (selectedUser?.id === user.id) {
        handleCloseSummary();
      }
    } catch (err) {
      console.error(err);
      setActionError(err instanceof Error ? err.message : 'Не удалось удалить пользователя.');
    } finally {
      setActionLoading(false);
    }
  }, [accessToken, handleCloseSummary, selectedUser, currentUser?.id]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Пользователи</h2>
          <p className="text-sm text-gray-600">Ищите пользователей по email или имени и просматривайте полную карточку клиента.</p>
        </div>
        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            type="search"
            placeholder="Поиск по email, имени или ID"
            value={query}
            onChange={event => setQuery(event.target.value)}
            className="rounded-full border border-gray-200 px-3 py-2 text-sm text-gray-700 focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
          >
            Найти
          </button>
        </form>
      </div>

      {error && (
        <p className="text-xs text-red-600" role="status">
          {error}
        </p>
      )}

      {isLoading && (
        <div className="rounded-2xl border border-gray-200 bg-gray-50 p-6 text-sm text-gray-600">
          Загружаем список пользователей…
        </div>
      )}

      {!isLoading && users.length === 0 && !error && (
        <div className="rounded-2xl border border-dashed border-gray-300 p-6 text-sm text-gray-600">
          Пользователи не найдены.
        </div>
      )}

      <div className="space-y-3">
        {users.map(user => (
          <div
            key={user.id}
            className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <p className="text-sm font-semibold text-gray-900">{user.name ?? user.email}</p>
              <p className="text-xs text-gray-500">{user.email}</p>
              <p className="text-xs text-gray-500">Роль: {user.role}</p>
              <p className="text-xs text-gray-500">
                Статус: {user.status === 'banned' ? 'Заблокирован' : 'Активен'}
              </p>
            </div>
            <PillButton onClick={() => void handleOpenSummary(user)}>Подробнее</PillButton>
          </div>
        ))}
      </div>

      {selectedUser && (
        <UserSummaryDrawer
          user={selectedUser}
          summary={summary}
          isLoading={isSummaryLoading}
          error={summaryError}
          onClose={handleCloseSummary}
          onBan={() => void handleBanUser(selectedUser)}
          onUnban={() => void handleUnbanUser(selectedUser)}
          onDelete={() => void handleDeleteUser(selectedUser)}
          isActionLoading={isActionLoading}
          actionError={actionError}
          currentUserId={currentUser?.id ?? null}
        />
      )}
    </div>
  );
}

interface UserSummaryDrawerProps {
  user: AuthUser;
  summary: AdminUserSummary | null;
  isLoading: boolean;
  error: string | null;
  onClose: () => void;
  onBan: () => void;
  onUnban: () => void;
  onDelete: () => void;
  isActionLoading: boolean;
  actionError: string | null;
  currentUserId: string | null;
}

function UserSummaryDrawer({
  user,
  summary,
  isLoading,
  error,
  onClose,
  onBan,
  onUnban,
  onDelete,
  isActionLoading,
  actionError,
  currentUserId
}: UserSummaryDrawerProps) {
  const stats = summary?.stats;
  const requests = useMemo(() => summary?.recentRequests.slice(0, 5) ?? [], [summary?.recentRequests]);
  const activity = useMemo(() => summary?.recentActivity.slice(0, 20) ?? [], [summary?.recentActivity]);
  const sessions = summary?.sessions ?? [];

  const formatDateTime = (value: string | null | undefined) =>
    value ? new Date(value).toLocaleString() : '—';

  const isSelf = currentUserId === user.id;

  return (
    <Modal
      isOpen
      onClose={onClose}
      className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
    >
        <div className="flex flex-col gap-3 border-b border-gray-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-wide text-gray-400">Карточка пользователя</p>
            <h3 className="text-2xl font-bold text-gray-900">{user.name ?? user.email}</h3>
            <p className="text-sm text-gray-600">{user.email}</p>
          </div>
          <PillButton onClick={onClose} className="px-3 py-1.5 text-sm">
            <X className="h-4 w-4" aria-hidden />
            Закрыть
          </PillButton>
        </div>
        <div className="mt-4 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
                user.status === 'banned'
                  ? 'bg-red-50 text-red-700'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {user.status === 'banned' ? 'Заблокирован' : 'Активен'}
            </span>
            {user.status === 'banned' && user.bannedAt && (
              <span className="text-xs text-gray-500">
                с {formatDateTime(user.bannedAt)}
              </span>
            )}
          </div>
          {!isSelf && (
            <div className="flex flex-wrap gap-2">
              {user.status === 'active' ? (
                <button
                  type="button"
                  onClick={onBan}
                  disabled={isActionLoading}
                  className="inline-flex items-center gap-2 rounded-full border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <ShieldOff className="h-4 w-4" aria-hidden />
                  Заблокировать
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onUnban}
                  disabled={isActionLoading}
                  className="inline-flex items-center gap-2 rounded-full border border-emerald-200 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden />
                  Разблокировать
                </button>
              )}
              <button
                type="button"
                onClick={onDelete}
                disabled={isActionLoading}
                className="inline-flex items-center gap-2 rounded-full border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
                Удалить
              </button>
            </div>
          )}
          {actionError && (
            <p className="text-xs text-red-600" role="status">
              {actionError}
            </p>
          )}
        </div>

        {error && (
          <p className="mt-4 text-sm text-red-600" role="status">
            {error}
          </p>
        )}

        {isLoading && !error && (
          <div className="mt-6 space-y-3">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="h-20 animate-pulse rounded-2xl bg-gray-100" />
            ))}
          </div>
        )}

        {!isLoading && !error && summary && (
          <div className="mt-6 space-y-8">
            <section className="grid gap-4 md:grid-cols-2">
              <ProfileTile label="Email" value={summary.user.email} icon={<Mail className="h-4 w-4" />} />
              <ProfileTile
                label="Дата регистрации"
                value={formatDateTime(summary.user.createdAt)}
                icon={<Clock3 className="h-4 w-4" />}
              />
              <ProfileTile label="Роль" value={summary.user.role} icon={<UserRound className="h-4 w-4" />} />
              <ProfileTile
                label="Статус"
                value={summary.user.status === 'banned' ? 'Заблокирован' : 'Активен'}
                icon={
                  summary.user.status === 'banned' ? (
                    <ShieldOff className="h-4 w-4" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" />
                  )
                }
              />
              <ProfileTile
                label="Последняя активность"
                value={formatDateTime(stats?.lastActivityAt)}
                icon={<Activity className="h-4 w-4" />}
              />
            </section>

            <section>
              <h4 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">KYC</h4>
              <div className="rounded-2xl border border-gray-200 bg-gray-50/80 p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <StatusBadge status={summary.kyc.status} size="md" />
                  <span className="text-xs text-gray-500">
                    Обновлено {formatDateTime(summary.kyc.updatedAt)}
                  </span>
                </div>
                {summary.kyc.note && (
                  <p className="mt-2 text-sm text-gray-600">Комментарий: {summary.kyc.note}</p>
                )}
                {summary.documents.length > 0 ? (
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {summary.documents.map(document => (
                      <a
                        key={document.id}
                        href={document.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-600 transition hover:border-blue-200 hover:text-blue-700"
                      >
                        <span className="flex items-center gap-2">
                          <FileText className="h-4 w-4" aria-hidden />
                          {document.originalName}
                        </span>
                        <span>{(document.size / 1024 / 1024).toFixed(2)} МБ</span>
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-gray-600">Документы не загружены.</p>
                )}
              </div>
            </section>

            <section>
              <h4 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Статистика заявок</h4>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {summary && [
                  { label: 'Всего', value: stats?.totalRequests ?? 0 },
                  { label: 'Ожидают', value: stats?.pendingRequests ?? 0 },
                  { label: 'Завершены', value: stats?.completedRequests ?? 0 },
                  { label: 'Отменены/ошибки', value: (stats?.cancelledRequests ?? 0) + (stats?.failedRequests ?? 0) }
                ].map(tile => (
                  <div key={tile.label} className="rounded-2xl border border-gray-200 bg-white p-4">
                    <p className="text-xs uppercase tracking-wide text-gray-400">{tile.label}</p>
                    <p className="text-2xl font-semibold text-gray-900">{tile.value}</p>
                  </div>
                ))}
              </div>
            </section>

            <section>
              <h4 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Последние устройства</h4>
              {sessions.length === 0 ? (
                <p className="text-sm text-gray-600">Активные сессии отсутствуют.</p>
              ) : (
                <div className="space-y-2">
                  {sessions.map(session => (
                    <div key={session.id} className="rounded-2xl border border-gray-200 bg-white p-3 text-sm text-gray-600">
                      <div className="flex items-center gap-2">
                        <MonitorSmartphone className="h-4 w-4 text-blue-600" aria-hidden />
                        <span>{session.userAgent ?? 'Неизвестное устройство'}</span>
                      </div>
                      <div className="mt-1 text-xs text-gray-500">
                        IP: {session.ipAddress ?? 'нет данных'} · Создана {formatDateTime(session.createdAt)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section>
              <div className="flex flex-col gap-3 lg:flex-row lg:gap-6">
                <div className="flex-1">
                  <h4 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Недавние заявки</h4>
                  {requests.length === 0 ? (
                    <p className="text-sm text-gray-600">Заявки отсутствуют.</p>
                  ) : (
                    <div className="space-y-2">
                      {requests.map(request => (
                        <div key={request.id} className="rounded-2xl border border-gray-200 bg-white p-3 text-sm text-gray-700">
                          <div className="flex items-center justify-between text-xs text-gray-500">
                            <span>#{request.id}</span>
                            <StatusBadge status={request.status} />
                          </div>
                          <p className="mt-1 text-sm font-semibold text-gray-900">
                            {request.from_amount.toLocaleString()} {request.from_token} → {request.to_amount.toLocaleString()} {request.to_token}
                          </p>
                          <p className="text-xs text-gray-500">Создана {formatDateTime(request.createdAt)}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex-1">
                  <h4 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Активность</h4>
                  {activity.length === 0 ? (
                    <p className="text-sm text-gray-600">События отсутствуют.</p>
                  ) : (
                    <ActivityFeed items={activity} compact />
                  )}
                </div>
              </div>
            </section>
          </div>
        )}
    </Modal>
  );
}

interface ProfileTileProps {
  label: string;
  value: string;
  icon?: ReactNode;
}

function ProfileTile({ label, value, icon }: ProfileTileProps) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-4">
      {icon && <div className="rounded-full bg-blue-50 p-2 text-blue-600">{icon}</div>}
      <div>
        <p className="text-xs uppercase tracking-wide text-gray-400">{label}</p>
        <p className="text-sm font-semibold text-gray-900">{value}</p>
      </div>
    </div>
  );
}
