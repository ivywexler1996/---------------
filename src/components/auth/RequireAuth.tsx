import { useEffect } from 'react';
import type { ReactElement } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';

interface RequireAuthProps {
  children: ReactElement;
}

export function RequireAuth({ children }: RequireAuthProps) {
  const { status, user } = useAuth();
  const location = useLocation();

  useEffect(() => {
    if (status !== 'unauthenticated') return;
    if (typeof window === 'undefined') return;

    const redirectPath = `${location.pathname}${location.search}`;
    try {
      sessionStorage.setItem('auth:redirect', redirectPath);
    } catch (error) {
      console.warn('[auth] Unable to persist redirect path', error);
    }

    window.dispatchEvent(new CustomEvent('ui:open-login'));
  }, [status, location.pathname, location.search]);

  if (status === 'loading') {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-200 border-t-blue-500" aria-hidden />
        <span className="sr-only">Загрузка личного кабинета…</span>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/" replace state={{ from: location.pathname + location.search }} />;
  }

  if (user.role === 'admin') {
    return <Navigate to="/admin" replace state={{ from: location.pathname + location.search }} />;
  }

  return children;
}
