import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, LogOut, User2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

export const USER_MENU_LINKS = [
  { label: 'Профиль', to: '/account/profile' },
  { label: 'Безопасность', to: '/account/security' },
  { label: 'Уведомления', to: '/account/notifications' },
  { label: 'Активность', to: '/account/activity' },
  { label: 'Заявки', to: '/account/requests' },
  { label: 'Верификация', to: '/account/verification' },
] as const;

const ADMIN_MENU_LINKS = [{ label: 'Админка', to: '/admin' as const }];

export function UserMenu() {
  const { user, status, logout } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const closeTimeoutRef = useRef<number | null>(null);
  const location = useLocation();

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current) return;
      if (!containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen]);

  useEffect(() => {
    // Auto-close dropdown after navigation.
    setIsOpen(false);
  }, [location.pathname]);

  const avatarUrl = user?.avatarUrl ?? null;
  const initials = useMemo(() => {
    if (!user) return '';
    const fullName = user.name?.trim() || user.email.split('@')[0] || '';
    if (!fullName) return '';
    const parts = fullName.split(/\s+/).filter(Boolean);
    if (!parts.length) return '';
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }, [user]);

  const displayName = user?.name?.trim() || user?.email || 'Профиль';

  const handleMouseEnter = () => {
    if (closeTimeoutRef.current) {
      window.clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
    setIsOpen(true);
  };

  const handleMouseLeave = () => {
    if (closeTimeoutRef.current) {
      window.clearTimeout(closeTimeoutRef.current);
    }
    closeTimeoutRef.current = window.setTimeout(() => {
      setIsOpen(false);
      closeTimeoutRef.current = null;
    }, 120);
  };

  const handleToggle = () => {
    setIsOpen(prev => !prev);
  };

  if (status === 'loading') {
    return (
      <div className="flex items-center gap-2">
        <div className="h-10 w-10 animate-pulse rounded-full bg-gray-200" />
        <div className="h-4 w-24 animate-pulse rounded-full bg-gray-200" />
      </div>
    );
  }

  if (!user) {
    return null;
  }

  const menuLinks = useMemo(() => {
    if (user.role === 'admin') {
      return ADMIN_MENU_LINKS;
    }
    return USER_MENU_LINKS;
  }, [user.role]);

  const menuHeading = user.role === 'admin' ? 'Администрирование' : 'Личный кабинет';

  return (
    <div
      ref={containerRef}
      className="relative"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onBlur={event => {
        if (!containerRef.current?.contains(event.relatedTarget as Node)) {
          setIsOpen(false);
        }
      }}
    >
      <button
        type="button"
        onClick={handleToggle}
        onFocus={() => setIsOpen(true)}
        className="flex items-center gap-2 rounded-full border border-gray-200 bg-white px-2.5 py-1.5 text-left shadow-sm transition hover:border-gray-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        aria-haspopup="menu"
        aria-expanded={isOpen}
      >
        <span className="inline-flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-blue-600 text-sm font-semibold text-white">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt="Аватар"
              className="h-full w-full object-cover"
              referrerPolicy="no-referrer"
            />
          ) : initials ? (
            initials
          ) : (
            <User2 className="h-4 w-4" aria-hidden />
          )}
        </span>
        <span className="hidden sm:flex flex-col leading-tight">
          <span className="text-xs text-gray-500">Мой AstrumBit</span>
          <span className="text-sm font-semibold text-gray-900">{displayName}</span>
        </span>
        <ChevronDown className={`h-4 w-4 text-gray-500 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div
          className="absolute right-0 z-50 mt-2 w-56 rounded-2xl border border-gray-200 bg-white p-2 shadow-xl ring-1 ring-black/5 focus:outline-none"
          role="menu"
        >
          <div className="px-3 py-2">
            <p className="text-xs uppercase tracking-wide text-gray-400">{menuHeading}</p>
          </div>
          <ul className="flex flex-col gap-1" role="none">
            {menuLinks.map(item => (
              <li key={item.to} role="none">
                <Link
                  to={item.to}
                  role="menuitem"
                  className="block rounded-xl px-3 py-2 text-sm font-medium text-gray-700 hover:bg-blue-50 hover:text-blue-700 focus:bg-blue-50 focus:text-blue-700 focus:outline-none"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="my-2 border-t border-gray-100" />
          <button
            type="button"
            role="menuitem"
            onClick={logout}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900 focus:bg-gray-50 focus:text-gray-900 focus:outline-none"
          >
            <LogOut className="h-4 w-4" aria-hidden />
            Выйти
          </button>
        </div>
      )}
    </div>
  );
}
