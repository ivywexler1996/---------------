import { NavLink, Outlet } from 'react-router-dom';

const ACCOUNT_NAV_ITEMS = [
  {
    path: 'profile',
    label: 'Профиль',
    description: 'Основные данные, контакты и аватар',
  },
  {
    path: 'security',
    label: 'Безопасность',
    description: 'Пароль и управление активными устройствами',
  },
  {
    path: 'privacy',
    label: 'Приватность',
    description: 'Политика обработки данных и согласия',
  },
  {
    path: 'notifications',
    label: 'Уведомления',
    description: 'Настройки внутренних оповещений',
  },
  {
    path: 'requests',
    label: 'Мои заявки',
    description: 'Статусы обменов и история операций',
  },
  {
    path: 'verification',
    label: 'Верификация',
    description: 'Статус KYC и требования к документам',
  },
  {
    path: 'documents',
    label: 'Обновить документы',
    description: 'Загрузка файлов и история проверок',
  },
  {
    path: 'activity',
    label: 'Активность',
    description: 'Журнал входов и действий в сервисе',
  },
] as const;

export function AccountLayout() {
  return (
    <div className="bg-gradient-to-br from-slate-50 via-white to-slate-100 py-12">
      <div className="max-w-7xl mx-auto px-4">
        <div className="mb-10 space-y-3">
          <p className="text-sm font-semibold uppercase tracking-wide text-blue-600">Личный кабинет</p>
          <h1 className="text-3xl font-bold text-gray-900">Управление аккаунтом AstrumBit</h1>
          <p className="text-base text-gray-600 max-w-2xl">
            Здесь вы можете обновить личные данные, настроить безопасность и контролировать статус документов.
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-[300px,1fr] items-start">
          <aside>
            <div className="rounded-3xl border border-gray-200 bg-white p-4 shadow-sm">
              <h2 className="px-3 pb-3 text-xs font-semibold uppercase tracking-wide text-gray-400">
                Разделы кабинета
              </h2>
              <nav aria-label="Навигация по личному кабинету" className="flex flex-col gap-1">
                {ACCOUNT_NAV_ITEMS.map(item => (
                  <NavLink
                    key={item.path}
                    to={item.path}
                  className={({ isActive }) =>
                    [
                      'rounded-2xl px-3 py-3 transition-colors ring-1 ring-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2',
                      isActive
                        ? 'bg-blue-50 text-blue-800 ring-blue-100'
                        : 'text-gray-700 hover:bg-gray-50 hover:text-blue-700'
                    ].join(' ')
                  }
                  >
                    <span className="block text-sm font-semibold">{item.label}</span>
                    <span className="mt-0.5 block text-xs text-gray-500">{item.description}</span>
                  </NavLink>
                ))}
              </nav>
            </div>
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
