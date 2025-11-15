import { Bell, ShieldCheck } from 'lucide-react';
import { useMemo } from 'react';
import { usePreferences } from '../../hooks/usePreferences';
import type { UserPreferences } from '../../types/auth';
import { AccountSection } from './components/AccountSection';

const CHANNELS: Array<{
  key: keyof UserPreferences;
  icon: typeof Bell;
  title: string;
  description: string;
}> = [
  {
    key: 'productUpdates',
    icon: Bell,
    title: 'Уведомления в кабинете',
    description: 'Сообщения внутри личного кабинета и напоминания о действиях по заявкам.',
  },
  {
    key: 'securityAlerts',
    icon: ShieldCheck,
    title: 'Системные оповещения',
    description: 'События о входах, смене пароля и подозрительной активности внутри кабинета.',
  },
];

export function NotificationsPage() {
  const { preferences, isLoading, isSaving, error, updatePreference, refresh } = usePreferences();

  const state = useMemo(() => {
    const current = preferences ?? {
      productUpdates: false,
      securityAlerts: true,
    };
    return CHANNELS.map(channel => ({
      ...channel,
      value: current[channel.key],
    }));
  }, [preferences]);

  return (
    <AccountSection
      title="Уведомления"
      description="Настройте каналы и типы уведомлений, чтобы получать только важную информацию."
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-gray-600">
          Мы бережно относимся к вашему времени: выбирайте, какие сообщения получать.
        </p>
        <button
          type="button"
          onClick={() => refresh()}
          className="inline-flex items-center rounded-full border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 hover:text-gray-900 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={isLoading}
        >
          {isLoading ? 'Обновляем…' : 'Обновить'}
        </button>
      </div>

      {error && (
        <p className="text-xs text-red-600" role="status" aria-live="polite">
          {error}
        </p>
      )}

      <div className="space-y-4">
        {state.map(channel => (
          <div
            key={channel.title}
            className="flex items-start gap-4 rounded-2xl border border-gray-200 p-4"
          >
            <div className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-blue-50">
              <channel.icon className="h-5 w-5 text-blue-600" aria-hidden />
            </div>
            <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-base font-semibold text-gray-900">{channel.title}</h3>
                <p className="text-sm text-gray-600">{channel.description}</p>
              </div>
              <label className="flex items-center gap-3 text-sm text-gray-600">
                <input
                  type="checkbox"
                  checked={channel.value}
                  onChange={event => {
                    void updatePreference(channel.key, event.target.checked);
                  }}
                  className="h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  disabled={isSaving}
                />
                <span>{channel.value ? 'Включено' : 'Выключено'}</span>
              </label>
            </div>
          </div>
        ))}
      </div>
    </AccountSection>
  );
}
