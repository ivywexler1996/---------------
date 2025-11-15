import { FormEvent, useEffect, useState } from 'react';
import { LogOut, ShieldCheck, Unlock } from 'lucide-react';
import { authApi } from '../../lib/api';
import type { AccountSession } from '../../types/account';
import { useAuth } from '../../contexts/AuthContext';
import { AccountSection } from './components/AccountSection';

const SECURITY_CARDS = [
  {
    icon: Unlock,
    title: 'Смена пароля',
    description: 'Меняйте пароль каждые 90 дней. После обновления все старые сессии сбрасываются.',
  },
  {
    icon: ShieldCheck,
    title: 'Доверенные устройства',
    description: 'Список устройств в разработке. При смене пароля все сеансы будут завершены.',
  },
] as const;

export function SecurityPage() {
  const { changePassword, accessToken } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [status, setStatus] = useState<'idle' | 'processing' | 'success' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<AccountSession[]>([]);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [isLoadingSessions, setIsLoadingSessions] = useState<boolean>(false);

  useEffect(() => {
    if (status !== 'success') return;
    const timer = window.setTimeout(() => setStatus('idle'), 2500);
    return () => window.clearTimeout(timer);
  }, [status]);

  const loadSessions = async () => {
    if (!accessToken) return;
    setIsLoadingSessions(true);
    setSessionsError(null);
    try {
      const response = await authApi.listSessions(accessToken);
      setSessions(response.sessions);
    } catch (err) {
      console.error(err);
      setSessionsError(err instanceof Error ? err.message : 'Не удалось загрузить сеансы.');
    } finally {
      setIsLoadingSessions(false);
    }
  };

  useEffect(() => {
    void loadSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!currentPassword.trim()) {
      setError('Укажите текущий пароль.');
      setStatus('error');
      return;
    }

    if (newPassword.length < 6) {
      setError('Новый пароль должен содержать минимум 6 символов.');
      setStatus('error');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Новый пароль и подтверждение не совпадают.');
      setStatus('error');
      return;
    }

    setStatus('processing');

    try {
      await changePassword({
        currentPassword,
        newPassword,
      });

      setStatus('success');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setStatus('error');
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Не удалось обновить пароль. Попробуйте ещё раз.');
      }
    }
  };

  return (
    <AccountSection
      title="Безопасность"
      description="Управляйте доступом к аккаунту: обновляйте пароль, следите за активными сеансами и контролируйте доверенные устройства."
    >
      <div className="grid gap-4 md:grid-cols-3">
        {SECURITY_CARDS.map(card => (
          <div
            key={card.title}
            className="rounded-2xl border border-gray-200 bg-gray-50/80 p-4"
          >
            <card.icon className="h-6 w-6 text-blue-600" aria-hidden />
            <h3 className="mt-3 text-base font-semibold text-gray-900">{card.title}</h3>
            <p className="mt-2 text-sm text-gray-600">{card.description}</p>
            <button
              type="button"
              className="mt-4 text-sm font-semibold text-blue-600/60"
              disabled
            >
              Настроить
            </button>
          </div>
        ))}
      </div>

      <form className="space-y-4 rounded-2xl border border-gray-200 bg-gray-50/80 p-6" onSubmit={handleSubmit}>
        <div>
          <h3 className="text-lg font-semibold text-gray-900">Смена пароля</h3>
          <p className="mt-1 text-sm text-gray-600">
            После обновления пароля мы автоматически выйдем из всех устройств, чтобы защитить ваш аккаунт.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 md:col-span-2">
            <label className="block text-sm font-semibold text-gray-700" htmlFor="current-password">
              Текущий пароль
            </label>
            <input
              id="current-password"
              type="password"
              value={currentPassword}
              onChange={event => setCurrentPassword(event.target.value)}
              className="w-full rounded-2xl border border-gray-200 px-4 py-3 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500"
              autoComplete="current-password"
              placeholder="Введите текущий пароль"
            />
          </div>
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-gray-700" htmlFor="new-password">
              Новый пароль
            </label>
            <input
              id="new-password"
              type="password"
              value={newPassword}
              onChange={event => setNewPassword(event.target.value)}
              className="w-full rounded-2xl border border-gray-200 px-4 py-3 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500"
              autoComplete="new-password"
              placeholder="Не менее 6 символов"
            />
          </div>
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-gray-700" htmlFor="confirm-password">
              Повторите новый пароль
            </label>
            <input
              id="confirm-password"
              type="password"
              value={confirmPassword}
              onChange={event => setConfirmPassword(event.target.value)}
              className="w-full rounded-2xl border border-gray-200 px-4 py-3 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500"
              autoComplete="new-password"
              placeholder="Повторите пароль"
            />
          </div>
        </div>

        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            {error}
          </div>
        )}

        {status === 'success' && !error && (
          <div className="rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
            Пароль обновлён. Все активные сессии были завершены.
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            className="inline-flex items-center justify-center rounded-full bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={status === 'processing'}
          >
            {status === 'processing' ? 'Обновляем…' : 'Обновить пароль'}
          </button>
          <p className="text-xs text-gray-500">
            Советы по безопасности: используйте уникальные пароли и храните их в менеджере.
          </p>
        </div>
      </form>

      <div className="space-y-3 rounded-2xl border border-gray-200 bg-white p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Активные сеансы</h3>
            <p className="text-sm text-gray-600">
              Закройте сеансы на устройствах, которыми больше не пользуетесь.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadSessions()}
            className="inline-flex items-center rounded-full border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition hover:border-gray-300 hover:text-gray-900 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isLoadingSessions}
          >
            {isLoadingSessions ? 'Обновляем…' : 'Обновить'}
          </button>
        </div>

        {sessionsError && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            {sessionsError}
          </div>
        )}

        {sessions.length === 0 && !isLoadingSessions && (
          <div className="rounded-2xl border border-dashed border-gray-300 p-4 text-sm text-gray-600">
            Активных сеансов не найдено. Войдите на устройстве, чтобы увидеть его здесь.
          </div>
        )}

        <div className="space-y-2">
          {sessions.map(session => (
            <div
              key={session.id}
              className="flex flex-col gap-2 rounded-2xl border border-gray-200 bg-gray-50/60 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                  {session.current && (
                    <span className="inline-flex items-center rounded-full bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-700">
                      Текущее устройство
                    </span>
                  )}
                  {!session.current && <span>Сеанс</span>}
                </div>
                <p className="text-xs text-gray-500">
                  {session.userAgent ?? 'Неизвестное устройство'}
                </p>
                <p className="text-xs text-gray-400">
                  IP: {session.ipAddress ?? '—'} · создан {new Date(session.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs text-gray-500">Действителен до {new Date(session.expiresAt).toLocaleString()}</span>
                {!session.current && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (!accessToken) return;
                      try {
                        await authApi.revokeSession(accessToken, session.id);
                        await loadSessions();
                      } catch (err) {
                        console.error(err);
                        setSessionsError(err instanceof Error ? err.message : 'Не удалось завершить сеанс.');
                      }
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-gray-200 px-3 py-1 text-sm text-gray-600 transition hover:border-red-200 hover:text-red-600"
                  >
                    <LogOut className="h-4 w-4" aria-hidden />
                    Завершить
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {sessions.length > 1 && (
          <button
            type="button"
            onClick={async () => {
              if (!accessToken) return;
              try {
                await authApi.revokeOtherSessions(accessToken);
                await loadSessions();
              } catch (err) {
                console.error(err);
                setSessionsError(err instanceof Error ? err.message : 'Не удалось завершить сеансы.');
              }
            }}
            className="inline-flex items-center justify-center rounded-full border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition hover:border-red-200 hover:text-red-600"
          >
            Завершить остальные сеансы
          </button>
        )}
      </div>
    </AccountSection>
  );
}
