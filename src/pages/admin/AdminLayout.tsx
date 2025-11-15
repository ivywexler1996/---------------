import { NavLink, Outlet } from 'react-router-dom';
import { useEffect, useState, useCallback } from 'react';
import { RefreshCw } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { adminApi } from '../../lib/api';

type BadgeKey = 'kyc' | 'requests' | 'support';
type AdminNavItem = { path: string; label: string; badgeKey?: BadgeKey };

const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { path: '', label: 'Обзор' },
  { path: 'kyc', label: 'KYC', badgeKey: 'kyc' },
  { path: 'requests', label: 'Заявки', badgeKey: 'requests' },
  { path: 'support', label: 'Поддержка', badgeKey: 'support' },
  { path: 'users', label: 'Пользователи' },
  { path: 'assets', label: 'Кошельки' },
];

export function AdminLayout() {
  const { accessToken } = useAuth();
  const [counts, setCounts] = useState<Record<BadgeKey, number>>({ kyc: 0, requests: 0, support: 0 });
  const [isCountsLoading, setCountsLoading] = useState(false);

  const refreshCounts = useCallback(async () => {
    if (!accessToken) return;
    setCountsLoading(true);
    try {
      const [kycPending, requestPending, supportOpen] = await Promise.all([
        adminApi.getKycEntries(accessToken, { status: 'pending' }),
        adminApi.getRequests(accessToken, { status: 'pending' }),
        adminApi.getSupportThreads(accessToken, { status: 'open' })
      ]);
      const activeSupportThreads = supportOpen.threads.filter(entry => !entry.thread.adminMuted);
      setCounts({
        kyc: kycPending.entries.length,
        requests: requestPending.requests.length,
        support: activeSupportThreads.length
      });
    } catch (error) {
      console.warn('[admin] Failed to refresh counters', error);
    } finally {
      setCountsLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void refreshCounts();
  }, [refreshCounts]);

  return (
    <div className="bg-slate-950/5 py-10">
      <div className="mx-auto max-w-7xl px-4">
        <div className="mb-8 flex flex-col gap-3">
          <p className="text-sm font-semibold uppercase tracking-wide text-blue-600">Администрирование</p>
          <h1 className="text-3xl font-bold text-gray-900">Панель управления AstrumBit</h1>
          <p className="text-sm text-gray-600">
            Управляйте заявками, верификациями пользователей и ролями команды.
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-[240px,1fr]">
          <aside className="rounded-3xl border border-gray-200 bg-white p-4 shadow-sm lg:sticky lg:top-6 lg:self-start">
            <div className="mb-3 flex items-center justify-between text-xs uppercase tracking-wide text-gray-400">
              <span>Разделы кабинета</span>
              <button
                type="button"
                onClick={() => void refreshCounts()}
                className="inline-flex items-center gap-1 rounded-full border border-gray-200 px-2 py-0.5 font-semibold text-gray-500 transition hover:border-blue-200 hover:text-blue-600"
                disabled={isCountsLoading}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isCountsLoading ? 'animate-spin' : ''}`} aria-hidden />
                <span className="text-[10px]">Обновить</span>
              </button>
            </div>
            <nav className="flex flex-col gap-1" aria-label="Навигация по панели администратора">
              {ADMIN_NAV_ITEMS.map(item => {
                const badgeKey = item.badgeKey;
                const badgeValue = badgeKey ? counts[badgeKey] : 0;
                return (
                  <NavLink
                    key={item.path || item.label}
                    to={item.path}
                    end={item.path === ''}
                    className={({ isActive }) =>
                      [
                        'flex items-center justify-between rounded-2xl px-3 py-3 text-sm font-semibold transition-colors ring-1 ring-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2',
                        isActive
                          ? 'bg-blue-600 text-white ring-blue-500'
                          : 'text-gray-700 hover:bg-blue-50 hover:text-blue-700'
                      ].join(' ')
                    }
                  >
                    <span>{item.label}</span>
                    {badgeKey && badgeValue > 0 && (
                      <span className="ml-3 inline-flex items-center rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">
                        {badgeValue}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </aside>

          <section className="min-w-0">
            <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
              <Outlet />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
