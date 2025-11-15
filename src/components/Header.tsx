import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { LoginModal } from './LoginModal';
import { RegisterModal } from './RegisterModal';
import { useAuth } from '../contexts/AuthContext';
import { UserMenu, USER_MENU_LINKS } from './auth/UserMenu';

const ADMIN_NAV_LINKS = [
  { label: 'Обзор', to: '/admin' },
  { label: 'KYC', to: '/admin/kyc' },
  { label: 'Заявки', to: '/admin/requests' },
  { label: 'Пользователи', to: '/admin/users' }
] as const;

type NavKey = 'exchange' | 'contacts' | 'rules' | null;

export function Header() {
  const [loginOpen, setLoginOpen] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [activeNav, setActiveNav] = useState<NavKey>(null);
  const location = useLocation();
  const { user, status, logout } = useAuth();

  const isAuthenticated = status === 'authenticated' && !!user;
  const isLoadingAuth = status === 'loading';
  const isAdmin = user?.role === 'admin';

  const accountLinks = useMemo(
    () =>
      isAdmin
        ? [{ label: 'Админка', to: '/admin' }]
        : USER_MENU_LINKS.map(link => ({ label: link.label, to: link.to })),
    [isAdmin]
  );

  const openLogin = () => {
    setRegisterOpen(false);
    setLoginOpen(true);
    setMobileNavOpen(false);
  };

  const openRegister = () => {
    setLoginOpen(false);
    setRegisterOpen(true);
    setMobileNavOpen(false);
  };

  const toggleMobileNav = () => setMobileNavOpen(prev => !prev);
  const closeMobileNav = () => setMobileNavOpen(false);

  useEffect(() => {
    if (!mobileNavOpen) return;
    setMobileNavOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  useEffect(() => {
    const { pathname, hash } = location;
    if (pathname.startsWith('/rules')) {
      setActiveNav('rules');
      return;
    }
    if (pathname !== '/') {
      setActiveNav(null);
      return;
    }
    if (hash === '#contacts') {
      setActiveNav('contacts');
    } else if (hash === '#exchange') {
      setActiveNav('exchange');
    } else {
      setActiveNav(null);
    }
  }, [location]);

  useEffect(() => {
    if (location.pathname !== '/' || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      entries => {
        const visible = entries
          .filter(entry => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) {
          const key = visible.target.getAttribute('data-nav-key') as NavKey;
          setActiveNav(key ?? null);
        }
      },
      { rootMargin: '-35% 0px -55% 0px', threshold: [0, 0.25, 0.5, 0.75, 1] }
    );

    const sections: Array<Element | null> = [
      document.querySelector('[data-nav-key="exchange"]'),
      document.querySelector('[data-nav-key="contacts"]')
    ];

    sections.forEach(section => {
      if (section) observer.observe(section);
    });

    return () => {
      observer.disconnect();
    };
  }, [location.pathname]);

  useEffect(() => {
    const handleOpenRegister = () => {
      openRegister();
    };
    window.addEventListener('ui:open-register', handleOpenRegister as EventListener);
    return () => {
      window.removeEventListener('ui:open-register', handleOpenRegister as EventListener);
    };
  }, []);

  useEffect(() => {
    const handleOpenLogin = () => {
      openLogin();
    };
    window.addEventListener('ui:open-login', handleOpenLogin as EventListener);
    return () => {
      window.removeEventListener('ui:open-login', handleOpenLogin as EventListener);
    };
  }, []);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mobileNavOpen]);

  const navLinkClass = (key: Exclude<NavKey, null>) =>
    `rounded-full px-3 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 ${
      activeNav === key
        ? 'bg-blue-50 text-blue-600 font-semibold'
        : 'text-gray-700 hover:text-gray-900'
    }`;

  const adminNavLinkClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-full px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 ${
      isActive ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-700 hover:bg-blue-50 hover:text-blue-700'
    }`;

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 absolute left-4 top-4 z-50 rounded-full bg-white px-4 py-2 text-sm font-semibold text-blue-700 shadow"
      >
        Перейти к содержимому
      </a>
      <header className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="grid grid-cols-[auto,1fr,auto] items-center gap-4">
            <Link
              to="/"
              className="flex items-center gap-2 text-2xl font-bold tracking-tight text-gray-900"
              aria-label="AstrumBit, главная страница"
            >
              <img
                src="/astrumbit-logo.svg"
                alt="AstrumBit"
                width={32}
                height={32}
                className="h-8 w-auto select-none"
                draggable={false}
              />
              <span>AstrumBit</span>
            </Link>

            <nav className="hidden md:flex items-center justify-center gap-3 text-sm">
              {isAdmin ? (
                ADMIN_NAV_LINKS.map(link => (
                  <NavLink key={link.to} to={link.to} className={adminNavLinkClass} end={link.to === '/admin'}>
                    {link.label}
                  </NavLink>
                ))
              ) : (
                <>
                  <NavLink
                    to="/#exchange"
                    className={navLinkClass('exchange')}
                    aria-current={activeNav === 'exchange' ? 'page' : undefined}
                  >
                    Обмен
                  </NavLink>
                  <Link
                    to="/rules"
                    className={navLinkClass('rules')}
                    aria-current={activeNav === 'rules' ? 'page' : undefined}
                  >
                    Правила сервиса
                  </Link>
                  <NavLink
                    to="/#contacts"
                    className={navLinkClass('contacts')}
                    aria-current={activeNav === 'contacts' ? 'page' : undefined}
                  >
                    Контакты
                  </NavLink>
                </>
              )}
            </nav>

            <div className="hidden md:flex items-center gap-3">
              {isLoadingAuth && (
                <div className="flex items-center gap-3">
                  <div className="h-9 w-20 animate-pulse rounded-full bg-gray-200" />
                  <div className="h-9 w-32 animate-pulse rounded-full bg-gray-200" />
                </div>
              )}
              {!isLoadingAuth && isAuthenticated && <UserMenu />}
              {!isLoadingAuth && !isAuthenticated && (
                <>
                  <button
                    type="button"
                    onClick={openLogin}
                    className="px-4 py-2 rounded-full border border-gray-200 text-sm font-medium text-gray-700 hover:border-gray-300 hover:text-gray-900 transition-colors"
                  >
                    Войти
                  </button>
                  <button
                    type="button"
                    onClick={openRegister}
                    className="px-4 py-2 rounded-full bg-blue-600 hover:bg-blue-700 text-sm font-semibold text-white transition-colors"
                  >
                    Регистрация
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 md:hidden">
              {!isLoadingAuth && isAuthenticated && <UserMenu />}
              <button
                type="button"
                onClick={toggleMobileNav}
                className="inline-flex items-center justify-center rounded-full border border-gray-200 p-2 text-gray-700 hover:border-gray-300 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                aria-label="Меню"
                aria-expanded={mobileNavOpen}
                aria-controls="mobile-nav"
              >
                <span className="sr-only">Меню</span>
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
            </div>
          </div>
        </div>

        {mobileNavOpen && (
          <div className="md:hidden border-t border-gray-200 px-4 pb-4">
            <nav
              className="mt-3 flex flex-col gap-2 text-sm text-gray-700"
              id="mobile-nav"
            >
              {isAdmin ? (
                ADMIN_NAV_LINKS.map(link => (
                  <NavLink
                    key={link.to}
                    to={link.to}
                    onClick={closeMobileNav}
                    className={({ isActive }) =>
                      `rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                        isActive ? 'bg-blue-600 text-white shadow-sm' : 'hover:bg-blue-50 hover:text-blue-700'
                      }`
                    }
                    end={link.to === '/admin'}
                  >
                    {link.label}
                  </NavLink>
                ))
              ) : (
                <>
                  <Link
                    to="/#exchange"
                    onClick={() => closeMobileNav()}
                    className={`rounded-xl px-4 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 ${
                      activeNav === 'exchange'
                        ? 'bg-blue-50 text-blue-600 font-semibold'
                        : 'hover:bg-gray-50 hover:text-gray-900'
                    }`}
                    aria-current={activeNav === 'exchange' ? 'page' : undefined}
                  >
                    Обмен
                  </Link>
                  <Link
                    to="/rules"
                    onClick={closeMobileNav}
                    className={`rounded-xl px-4 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 ${
                      activeNav === 'rules'
                        ? 'bg-blue-50 text-blue-600 font-semibold'
                        : 'hover:bg-gray-50 hover:text-gray-900'
                    }`}
                    aria-current={activeNav === 'rules' ? 'page' : undefined}
                  >
                    Правила сервиса
                  </Link>
                  <Link
                    to="/#contacts"
                    onClick={() => closeMobileNav()}
                    className={`rounded-xl px-4 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 ${
                      activeNav === 'contacts'
                        ? 'bg-blue-50 text-blue-600 font-semibold'
                        : 'hover:bg-gray-50 hover:text-gray-900'
                    }`}
                    aria-current={activeNav === 'contacts' ? 'page' : undefined}
                  >
                    Контакты
                  </Link>
                </>
              )}
              {isAuthenticated ? (
                <>
                  {!isAdmin && (
                    <div className="mt-2 flex flex-col gap-1">
                      {accountLinks.map(link => (
                        <Link
                          key={link.to}
                          to={link.to}
                          onClick={closeMobileNav}
                          className="rounded-xl px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-blue-50 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                        >
                          {link.label}
                        </Link>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      closeMobileNav();
                    }}
                    className="mt-3 flex items-center justify-center gap-2 rounded-full border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                  >
                    Выйти
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={openLogin}
                    className="mt-2 rounded-full border border-gray-200 px-4 py-2 text-left font-medium text-gray-700 hover:border-gray-300 hover:text-gray-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                  >
                    Войти
                  </button>
                  <button
                    type="button"
                    onClick={openRegister}
                    className="rounded-full bg-blue-600 hover:bg-blue-700 px-4 py-2 font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                  >
                    Регистрация
                  </button>
                </>
              )}
            </nav>
          </div>
        )}
      </header>

      <LoginModal
        isOpen={loginOpen}
        onClose={() => setLoginOpen(false)}
        onSwitch={openRegister}
      />
      <RegisterModal
        isOpen={registerOpen}
        onClose={() => setRegisterOpen(false)}
        onSwitch={openLogin}
      />
    </>
  );
}
