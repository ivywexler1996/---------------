import { useCallback, useEffect, useState } from 'react';
import { FileCheck2, ShieldAlert, Users, RefreshCw } from 'lucide-react';
import { adminApi } from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';

interface DashboardStats {
  totalUsers: number;
  admins: number;
  pendingKyc: number;
  pendingRequests: number;
}

export function AdminDashboardPage() {
  const { accessToken } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);

  const refreshStats = useCallback(async () => {
    if (!accessToken) return;
    setIsLoading(true);
    setError(null);
    try {
      const [kyc, requests, users] = await Promise.all([
        adminApi.getKycEntries(accessToken, { status: 'pending' }),
        adminApi.getRequests(accessToken, { status: 'pending' }),
        adminApi.getUsers(accessToken)
      ]);

      const totalUsers = users.users.length;
      const admins = users.users.filter(user => user.role === 'admin').length;

      setStats({
        totalUsers,
        admins,
        pendingKyc: kyc.entries.length,
        pendingRequests: requests.requests.length
      });
      setLastUpdatedAt(new Date().toISOString());
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Не удалось загрузить данные.');
    } finally {
      setIsLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void refreshStats();
  }, [refreshStats]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Обзор</h2>
          <p className="text-sm text-gray-600">Ключевые показатели за последние 24 часа.</p>
          {lastUpdatedAt && (
            <p className="text-xs text-gray-400">Обновлено {new Date(lastUpdatedAt).toLocaleTimeString()}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => void refreshStats()}
          className="inline-flex items-center gap-2 rounded-full border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 transition hover:border-blue-200 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={isLoading}
        >
          <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} aria-hidden />
          Обновить
        </button>
      </div>

      {error && (
        <p className="text-xs text-red-600" role="status">
          {error}
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          icon={Users}
          title="Пользователи"
          value={stats?.totalUsers ?? 0}
          hint={isLoading ? 'Загрузка…' : `${stats?.admins ?? 0} с правами администратора`}
          loading={isLoading}
        />
        <StatCard
          icon={ShieldAlert}
          title="Ожидают KYC"
          value={stats?.pendingKyc ?? 0}
          hint="Проверьте документы, чтобы открыть лимиты"
          loading={isLoading}
        />
        <StatCard
          icon={FileCheck2}
          title="Заявки в обработке"
          value={stats?.pendingRequests ?? 0}
          hint="Статусы обновляются в реальном времени"
          loading={isLoading}
        />
      </div>

      <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4 text-sm text-blue-900">
        <p>
          Советы: проверяйте KYC в порядке очереди, следите за подозрительными заявками и регулярно просматривайте журнал
          активности для контроля доступа.
        </p>
      </div>
    </div>
  );
}

interface StatCardProps {
  icon: typeof Users;
  title: string;
  value: number;
  hint: string;
  loading?: boolean;
}

function StatCard({ icon: Icon, title, value, hint, loading }: StatCardProps) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50">
          <Icon className="h-5 w-5 text-blue-600" aria-hidden />
        </div>
        <span className="text-xs font-semibold uppercase text-gray-400">Последние 24ч</span>
      </div>
      <div className="mt-4">
        <p className="text-sm text-gray-500">{title}</p>
        <p className="text-2xl font-bold text-gray-900">{loading ? '—' : value}</p>
        <p className="text-xs text-gray-500">{hint}</p>
      </div>
    </div>
  );
}
