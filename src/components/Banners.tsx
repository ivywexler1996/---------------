import { MediaCard } from './ui/MediaCard';

export function Banners() {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-6">
      <MediaCard
        className="hover:border-orange-400 transition-colors focus-within:ring-0 focus-visible:ring-0 ring-0 ring-offset-0"
        media={{ kind: 'image', src: '/MetaMask-icon-Fox.svg', alt: 'Логотип MetaMask' }}
        title="Подключай MetaMask"
        secondary="Подключите кошелёк MetaMask, чтобы подтверждать обмены в AstrumBit и управлять активами в пару кликов, куда бы вы ни заходили." 
        secondaryClamp={0}
        footer={{
          variant: 'custom',
          content: (
            <a
              href="https://metamask.io/download/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center rounded-full bg-orange-500 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-orange-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 sm:w-auto"
            >
              Подключить
            </a>
          ),
        }}
      />
      <MediaCard
        className="hover:border-blue-400 transition-colors focus-within:ring-0 focus-visible:ring-0 ring-0 ring-offset-0"
        media={{ kind: 'image', src: '/authentication.svg', alt: 'Аутентификация и безопасность' }}
        title="Приватность и безопасность"
        secondary="Шифруем данные, подтверждаем устройства и не делимся вашей информацией с третьими лицами."
        footer={{
          variant: 'custom',
          content: (
            <a
              href="/rules#privacy"
              className="inline-flex w-full items-center justify-center rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 sm:w-auto"
            >
              Подробнее
            </a>
          ),
        }}
      />
      <MediaCard
        className="hover:border-emerald-400 transition-colors focus-within:ring-0 focus-visible:ring-0 ring-0 ring-offset-0"
        media={{ kind: 'image', src: '/connect-world.svg', alt: 'Пользователи по всему миру' }}
        title="Нам доверяют по всему миру"
        secondary="10 000+ пользователей, 45+ стран и высокая оценка поддержки."
        secondaryClamp={3}
        footer={{
          variant: 'custom',
          content: (
            <a
              href="/rules#reviews"
              className="inline-flex w-full items-center justify-center rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 sm:w-auto"
            >
              Читать отзывы
            </a>
          ),
        }}
      />
      <MediaCard
        className="hover:border-purple-400 transition-colors focus-within:ring-0 focus-visible:ring-0 ring-0 ring-offset-0"
        media={{ kind: 'image', src: '/online-banking.svg', alt: 'Все удобства онлайн-банкинга' }}
        title="Все удобства — в одном месте"
        secondary="Сохраняйте пресеты, отслеживайте уведомления внутри кабинета, ведите историю обменов и управляйте сервисом в пару кликов."
        secondaryClamp={3}
        footer={{
          variant: 'custom',
          content: (
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('ui:open-register'))}
              className="inline-flex w-full items-center justify-center rounded-full bg-purple-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-purple-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 sm:w-auto"
            >
              Зарегистрироваться
            </button>
          ),
        }}
      />
    </div>
  );
}
