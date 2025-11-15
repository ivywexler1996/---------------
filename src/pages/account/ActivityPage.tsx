import { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import { accountApi } from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import type { AccountActivity } from '../../types/account';
import { AccountSection } from './components/AccountSection';
import { ActivityFeed } from './components/ActivityFeed';

export function ActivityPage() {
  const { accessToken } = useAuth();
  const [activities, setActivities] = useState<AccountActivity[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadActivities = async (cursor: string | null = null) => {
    if (!accessToken) return;
    const isInitial = cursor === null && activities.length === 0;
    if (isInitial) {
      setIsLoading(true);
    } else {
      setIsLoadingMore(true);
    }
    setError(null);
    try {
      const response = await accountApi.getActivity(accessToken, {
        limit: 20,
        cursor: cursor ?? undefined,
      });
      setActivities(prev => (cursor ? [...prev, ...response.items] : response.items));
      setNextCursor(response.nextCursor);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Не удалось загрузить активность.');
    } finally {
      setIsLoading(false);
      setIsLoadingMore(false);
    }
  };

  useEffect(() => {
    void loadActivities();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  const showEmptyState = !isLoading && activities.length === 0 && !error;
  const hasMore = Boolean(nextCursor);
  const handleLoadMore = () => {
    if (nextCursor) {
      void loadActivities(nextCursor);
    }
  };

  return (
    <AccountSection
      title="Активность"
      description="Журнал недавних действий в аккаунте: входы, операции и изменения настроек."
    >
      <div className="rounded-2xl border border-gray-200 bg-gray-50/80 p-4">
        <div className="flex items-center gap-3">
          <Activity className="h-5 w-5 text-blue-600" aria-hidden />
          <p className="text-sm text-gray-600">
            История хранится 90 дней. Завершайте подозрительные сеансы в разделе «Безопасность».
          </p>
        </div>
      </div>

      {error && (
        <p className="text-xs text-red-600" role="status" aria-live="polite">
          {error}
        </p>
      )}

      <ActivityFeed
        items={activities}
        hasMore={hasMore}
        onLoadMore={hasMore ? handleLoadMore : undefined}
        isLoadingMore={isLoadingMore}
        emptyMessage={showEmptyState ? 'Здесь появится история действий после использования личного кабинета.' : undefined}
      />
    </AccountSection>
  );
}
