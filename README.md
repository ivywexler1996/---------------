# AstrumBit Exchange Platform

> Полноценный SPA + Express API для крипто/фиат‑обменника «Обменка»: лендинг с калькулятором, отправка заявок, личный кабинет, админка, Telegram-уведомления и файловое/объектное хранилище.
> Документация ведётся только на русском языке, отдельная англоязычная версия не поддерживается.

## Возможности
- Калькулятор обмена с котировками CoinGecko, TTL на фиксацию курса и валидацией комиссий (`src/components/Converter.tsx`, `src/components/RequestModal.tsx`).
- Авторизация на Argon2 + JWT: регистрация, логин, refresh, управление сессиями, смена пароля и аватара (`src/contexts/AuthContext.tsx`, `server/src/routes/auth.ts`). Никаких подтверждений email/телефона, писем с кодами или 2FA — пользователь просто указывает контакты, а пароль можно сменить только из профиля при действующей сессии.
- Личный кабинет: профиль, безопасность, уведомления, предпочтения, история заявок, документы и статусы KYC (`src/pages/account/*`, `server/src/routes/account.ts`, `server/src/routes/kyc.ts`).
- Админка для заявок, пользователей и проверок с фильтрами и сменой статусов (`src/pages/admin/*`, `server/src/routes/admin.ts`).
- Прокси к CoinGecko с кэшированием и rate-limit (`src/hooks/useMarkets.ts`, `server/src/routes/markets.ts`, `server/src/routes/prices.ts`).
- Telegram-уведомления о заявках, KYC, статусах и формах контакта (`server/src/services/telegramService.ts`).
- Отдельная страница правил (`rules.html` + `src/pages/rules.tsx`) и виджет «живой» поддержки (`src/components/LiveSupport.tsx`).

## Стек
| Слой | Технологии |
| --- | --- |
| Фронтенд | Vite 5, React 18, React Router 6, TypeScript 5, Tailwind CSS 3, lucide-react, big.js |
| Бэкенд | Node 20+, Express 4, Zod, Argon2, JSON Web Tokens, Helmet, express-rate-limit, multer, AWS SDK v3 |
| Инфраструктура | ESLint 9, TypeScript tsc, Supabase SQL миграции (опционально), Telegram Bot API |

## Структура репозитория
```
.
├── src/                 # React-приложение (страницы, компоненты, контексты, хуки, utils)
├── public/              # Статика Vite
├── rules.html           # Стендэлон entrypoint для страницы правил
├── server/
│   ├── src/             # Express (config, routes, services, storage)
│   ├── data/            # auth-db.json (файловая БД)
│   ├── uploads/         # Локальное хранилище файлов
│   └── package.json
├── supabase/migrations  # SQL миграции для Postgres/Supabase
├── package.json         # Скрипты фронтенда
└── server/package.json  # Скрипты бэкенда
```

## Быстрый старт

### Требования
- Node.js 20+ и npm 10+ (в проекте ESM-модули).
- (Опционально) Supabase CLI ≥ 1.181.0 для применения SQL миграций.
- (Опционально) Telegram bot token + chat id для уведомлений.

### Установка зависимостей
```bash
npm install
npm install --prefix server
```

### Переменные окружения

#### Фронтенд (`.env`)
```bash
VITE_API_BASE_URL=http://localhost:3001
VITE_QUOTE_TTL_MS=60000
VITE_MARKETS_VS=usd
VITE_MARKETS_PER_PAGE=100
VITE_MARKETS_REFRESH_MS=120000
VITE_MARKETS_MIN_CAP=50000000
VITE_MARKETS_MIN_VOLUME=10000000
```
> У клиента учитываются только переменные с префиксом `VITE_`.

#### Бэкенд (`server/.env`)
```bash
cp server/.env.example server/.env
```
| Переменная | Обязательна | По умолчанию | Комментарий |
| --- | --- | --- | --- |
| NODE_ENV | нет | development | В production включает боевые настройки Helmet и логов. |
| PORT | нет | 3001 | Порт API. |
| DATABASE_FILE | нет | ./data/auth-db.json | Путь к JSON-хранилищу. |
| JWT_ACCESS_SECRET / JWT_REFRESH_SECRET | да | — | Сильные случайные строки. |
| JWT_ACCESS_EXPIRES_IN / JWT_REFRESH_EXPIRES_IN | нет | 15m / 30d | TTL токенов. |
| FRONTEND_URL / ADMIN_FRONTEND_URL | нет | — | Попадают в CORS allowlist. |
| ALLOWED_ORIGINS | нет | — | Доп. список origin через запятую. |
| COINGECKO_API_URL / COINGECKO_SIMPLE_PRICE_URL | нет | официальные | Апстримы для прокси. |
| COINGECKO_API_KEY | нет | — | `x-cg-demo-api-key`, увеличивает квоты. |
| MARKETS_CACHE_TTL_MS / PRICES_CACHE_TTL_MS | нет | 120000 / 60000 | TTL кэша CoinGecko-прокси. |
| ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_NAME | нет | — | При старте создаётся/обновляется админ. |
| STORAGE_DRIVER | нет | local | `local` или `s3`. |
| STORAGE_LOCAL_PATH / STORAGE_LOCAL_BASE_URL | нет | ./uploads / /uploads | Путь и URL для локального хранилища. |
| STORAGE_SIGNED_URL_EXPIRES_IN | нет | 300 | Срок действия подписанных ссылок. |
| STORAGE_PUBLIC_BASE_URL | нет | — | (Опционально) публичный базовый URL для файлов с открытым доступом (например, CDN для аватаров). |
| S3_BUCKET, S3_REGION, S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_FORCE_PATH_STYLE | для STORAGE_DRIVER=s3 | — | Настройки S3-совместимого хранилища. |
| TELEGRAM_BOT_TOKEN / TELEGRAM_SUPPORT_CHAT_ID | нет | — | Включают Telegram-уведомления. |

После изменения `.env` перезапустите соответствующий процесс.

### Запуск в разработке
```bash
# фронт
npm run dev

# сервер
npm run dev --prefix server
```
- SPA доступно на `http://localhost:5173`.
- API слушает `http://localhost:3001` и раздаёт `/uploads` (при `STORAGE_DRIVER=local`).

### Production-сборка
```bash
npm run build            # сборка SPA -> dist/
npm run preview          # проверка собранного SPA
npm run build --prefix server
NODE_ENV=production node server/dist/index.js
```
Убедитесь, что процесс API имеет права на `server/data` и `server/uploads`.

## Скрипты npm

| Команда | Назначение |
| --- | ---npm run dev --prefix server |
| `npm run dev` | Dev-сервер Vite. |
| `npm run build` | Production-сборка SPA. |
| `npm run preview` | Локальный сервер для проверки `dist/`. |
| `npm run lint` | ESLint по фронтенду. |
| `npm run typecheck` | `tsc --noEmit` для фронтенда. |

| Команда (`--prefix server`) | Назначение |
| --- | --- |
| `npm run dev --prefix server` | Watch-режим API через tsx. |
| `npm run build --prefix server` | Компиляция API в `server/dist`. |
| `npm run start --prefix server` | Запуск собранного API (`node dist/index.js`). |

## Архитектура

### Клиент
- `src/App.tsx` регистрирует публичные маршруты (`/`, `/rules`) и защищённые `/account/*` и `/admin/*` (через `RequireAuth` / `RequireAdmin`).
- `src/contexts/AuthContext.tsx` хранит пользователя, access-token и статус, автообновляет токен за 30 секунд до истечения и предоставляет методы профиля, пароля, аватара и сессий.
- `src/components/Converter.tsx` тянет цены через `/prices`, учитывает сервисную и сетевую комиссии и отслеживает `VITE_QUOTE_TTL_MS`.
- `src/components/RequestModal.tsx` валидирует форму, проверяет актуальность котировки и отправляет заявки на `/requests`.
- `src/pages/account/*` закрывают профиль, безопасность, уведомления, историю, документы и статусы KYC.
- `src/pages/admin/*` предоставляют панели KYC/Requests/Users; доступ ограничен ролью `admin`.
- `src/hooks/useMarkets.ts` опрашивает `/markets`, ставит обновления на паузу при скрытии вкладки и отдаёт дату обновления, ошибки и функцию `refresh`.
- `src/components/LiveSupport.tsx` имитирует live-чат на клиенте (автозаполняет имя/почту авторизованного пользователя).
- `rules.html` + `src/pages/rules.tsx` позволяют собрать страницу правил отдельным бандлом.

### Сервер
- `server/src/index.ts` настраивает Express (CORS, Helmet, morgan, cookieParser, JSON body), раздаёт `/uploads` для локального хранилища, обеспечивает наличие администратора и вешает все маршруты.
- `server/src/db.ts` реализует файловую БД (JSON) с репозиториями для пользователей, refresh-токенов, заявок, активности, документов, статусов KYC, email-верификаций и сбросов пароля.
- Основные маршруты:
  - `routes/auth.ts` — регистрация, логин, refresh/logout, профиль, смена пароля (только при активной сессии), загрузка/удаление аватара и управление сессиями. Подтверждений email/телефона, отправки писем и восстановления пароля по email нет по дизайну.
  - `routes/account.ts` — предпочтения уведомлений и аудит активности (курсорная пагинация).
  - `routes/exchange.ts` — rate-limit, проверка курсов, TTL котировки, минимальные суммы, сохранение заявок, лог активности и уведомление поддержки.
  - `routes/kyc.ts` — загрузка до 5 файлов по 10 МБ (PDF/JPEG/PNG), сохранение через `storage`, выдача подписанных URL, смена статуса.
  - `routes/admin.ts` — просмотр и изменение статусов KYC, список заявок с фильтрами, смена статусов заявок, поиск пользователей и смена ролей (с защитой от снятия последнего администратора).
  - `routes/markets.ts` / `routes/prices.ts` — прокси CoinGecko с кэшированием, инфлайт запросами и fallback на устаревшие данные.
  - `routes/support.ts` — форма контактов (валидация + rate-limit) с отправкой в Telegram.
- `server/src/storage` содержит драйверы `local` (ФС) и `s3` (AWS SDK v3) и вспомогательные функции для подписанных ссылок.
- `server/src/config/assets.ts` повторяет список активов и депозитных адресов; поддерживайте синхронность с `src/data/assets.ts`.
- `server/src/services/telegramService.ts` отправляет сообщения только при наличии `TELEGRAM_BOT_TOKEN` и `TELEGRAM_SUPPORT_CHAT_ID`.

### Хранение и интеграции
- По умолчанию всё хранится в `server/data/auth-db.json`. Для «чистого листа» остановите API и удалите файл — при старте он создастся заново.
- Загруженные файлы (аватары и KYC) хранятся через общий `storage` слой: локально — в `server/uploads`, в проде — в S3/MinIO (заполните `S3_*` + `STORAGE_PUBLIC_BASE_URL` для CDN). Аватары сохраняются как WebP 512×512 и отдаются по прямым ссылкам, документы KYC — только через подписанные URL.
- Telegram использует `sendMessage`; добавьте бота в чат и сохраните числовой chat id (`@userinfobot` или `@RawDataBot` помогут его получить).

## Контакты, уведомления и приватность
- Подтверждений email/телефона, кодов и 2FA нет: поля редактируются прямо в профиле (`src/pages/account/ProfilePage.tsx`), изменения не запускают письма или SMS.
- Уведомления — это исключительно два внутренних канала (`productUpdates` и `securityAlerts`) в `src/pages/account/NotificationsPage.tsx`; они влияют только на клиентские подсказки и будущие встроенные уведомления. Массовых рассылок, push и внешних оповещений не предусмотрено.
- Раздел «Приватность» несёт чисто справочную нагрузку (`src/pages/account/PrivacyPage.tsx`): сроки хранения, уровень доступа и регламент удаления данных. При обновлении текста следите, чтобы он не дублировал содержание страницы уведомлений и ссылался на SPA-маршрут `/rules`, а не на отдельный `rules.html`.
- Любые упоминания email-рассылок или push (например, в `src/components/Banners.tsx` и `src/pages/HomePage.tsx`) следует трактовать как внутренние уведомления в кабинете, чтобы не вводить пользователей в заблуждение.

## Медиа: аватары и документы
- Файлы проходят через общий адаптер `server/src/storage`: для `local` данные лежат в `server/uploads`, для `s3` — в указанном бакете. `STORAGE_PUBLIC_BASE_URL` позволяет выдать CDN-путь без подписи.
- Аватары (`POST /auth/avatar`) всегда конвертируются в WebP 512×512 (sharp) и сохраняются с публичным доступом; фронтенд получает готовый URL через `resolveAvatarUrl`. В режиме разработки запросы к `/uploads` автоматически проксируются Vite (`vite.config.ts`), поэтому не смешивайте хосты `127.0.0.1` и `localhost`.
- Если фото больше не нужно, используйте `DELETE /auth/avatar`: сервер удаляет объект (локальный файл или ключ в S3) и добавляет запись `avatar_deleted` в журнал активности, а в профиле появляется кнопка «Удалить фото».
- Документы KYC (`POST /kyc/documents`) попадают в приватное хранилище. Для клиента генерируются подписанные ссылки через `getObjectUrl`, поэтому их нельзя кешировать на длительный срок или расшаривать вовне.
- Перед выкладкой продовой среды определите, где будут жить аватары/документы: локальный диск подходит только для dev/staging. Для S3-совместимого варианта обязательно заполните `S3_*` и задайте разумный срок жизни подписей (`STORAGE_SIGNED_URL_EXPIRES_IN`), чтобы ссылки из админки не протухали слишком быстро.

## Жизненный цикл заявки
1. Пользователь считает котировку в `Converter`; формируется `quote_expires_at`, сервисная и сетевая комиссии.
2. `RequestModal` собирает форму, проверяет обязательные поля и отправляет POST `/requests` (если есть access-token — заявка привязывается к пользователю).
3. Сервер заново тянет цены у CoinGecko (через `fetchSimplePrices`), проверяет расхождения (tolerance зависит от `decimals`), TTL, лимиты и адрес депозита.
4. Заявка сохраняется в `exchangeRequestRepository`, при необходимости логируется активность и отсылается Telegram-уведомление.
5. Администратор меняет статус через `/admin/requests/:id/status`, что также логируется и отправляется в Telegram.

## Известные проблемы и задачи
- **Дублирование «Уведомлений» и «Приватности».** Оба раздела пересекаются по содержанию. Стоит оставить тумблеры только в `NotificationsPage`, а в `PrivacyPage` вынести регламент хранения/удаления без повторов.
- **Статусы и кнопки в админке визуально «прыгают».** Активные элементы в `src/pages/admin/AdminLayout.tsx`, `AdminKycPage.tsx` и `AdminRequestsPage.tsx` меняют ширину/контраст. Добавьте фиксированную ширину, единый фокус-стейт и стабильные иконки, чтобы кнопки «Все», «Ожидают», «Утвержденные», «Отклоненные», «Не начаты» и «Обновить» вели себя предсказуемо.
- **Список активности пользователя перегружен.** `src/pages/account/ActivityPage.tsx` выводит «сырые» IP/UA, запись выглядит тяжело. План: сгруппировать события по датам, упростить user-agent (как в `AdminUsersPage`) и убрать дублирующий текст.
- **Периодический выход из аккаунта после клика по лого/обновления страницы.** Причина — расхождение хостов (`localhost` vs `127.0.0.1`) и гонки refresh. В `AuthContext` уже добавлен single-flight refresh, но важно запускать фронт и API на одном hostname и не уходить на `rules.html`, иначе контекст авторизации теряется.
- **Ошибки UI слишком навязчивы.** Несмотря на «тихий» `NETWORK` в `src/lib/api.ts`, многие страницы (`ProfilePage`, `NotificationsPage`, `AdminKycPage`, `AdminRequestsPage`, `AdminUsersPage`) по-прежнему показывают красные баннеры. Для сетевых ошибок используйте `requestSafe` и лаконичные inline-подсказки.
- **Карточка пользователя в админке должна помогать аналитике.** Сейчас `AdminUsersPage` уже подтягивает до 100 событий, 20 заявок и 5 последних сессий, но нужно убедиться, что карточка открывается быстрее (предзагрузка) и скрывает неиспользуемые действия.
- **Создание новых админов/пользователей убрано.** Управление ролями теперь выполняется скриптами/seed, а интерфейс `AdminUsersPage` только показывает сводку (контакты, текущий баланс, KYC, последние действия). Если требуется право менять роли из UI, придётся добавить отдельный защищённый поток одобрений.
- **Запрос на хранение медиа.** Решение принято: KYC остаётся приватным, аватары — публичными. Если добавляете новые типы файлов, сразу определяйте их видимость и место хранения, чтобы не смешивать приватные и публичные ключи в одном бакете.

## Supabase / Postgres миграции (опционально)
- `supabase/migrations/20251012060611_create_exchange_requests.sql` — таблица `exchange_requests`, RLS и политики.
- `supabase/migrations/20251012113000_add_quote_metadata.sql` — сети, курс, комиссии и TTL.
Применение:
```bash
supabase start
supabase db reset
```
Если переходите на Postgres в проде, замените файловые репозитории на реальные запросы.

## Проверка качества
- `npm run lint`
- `npm run typecheck`
- `npm run build` и `npm run build --prefix server`
Тестов нет — рекомендуется добавить хотя бы smoke-тесты API (например, supertest) и компонентные тесты, когда проект расширится.

## Что не включено
- Нет подтверждения email и телефона: поля редактируются напрямую, сервис не отправляет письма или коды.
- Нет восстановления доступа по email и нет писем “Забыли пароль” — пароль меняется только из настроек безопасности при активной сессии или вручную администратором.
- Нет 2FA (TOTP/SMS/WebAuthn), magic-link и других альтернативных способов входа.
- Нет автоматических email/SMS уведомлений; единственный канал оповещений — Telegram (если настроен бот).

## Устранение неполадок
- **CORS**: убедитесь, что `FRONTEND_URL`, `ADMIN_FRONTEND_URL` и `ALLOWED_ORIGINS` совпадают с фактическими origin (схема + хост + порт).
- **«Котировка устарела»**: синхронизируйте `VITE_QUOTE_TTL_MS` (клиент) и `QUOTE_TTL_MS` в `server/src/routes/exchange.ts`.
- **429/502 в блоке рынков**: добавьте `COINGECKO_API_KEY` или увеличьте `MARKETS_CACHE_TTL_MS`.
- **Проблемы с загрузкой документов**: проверьте `STORAGE_DRIVER`, права на `server/uploads` или параметры S3.
- **Нет уведомлений в Telegram**: бот должен быть в чате, `TELEGRAM_SUPPORT_CHAT_ID` — правильный числовой id.
- **Нет администратора**: при старте сервер создаёт/обновляет пользователя из `ADMIN_EMAIL`. При необходимости пересоздайте БД (удалите `server/data/auth-db.json` при остановленном API).
- **Не приходят письма с подтверждением или сбросом**: это ожидаемо — проект не отправляет email/SMS и не требует подтверждений. Смените пароль в разделе «Безопасность» или обновите контакты вручную.

## Кастомизация
- Активы, комиссии и адреса — в `src/data/assets.ts` и `server/src/config/assets.ts`. Обновляйте обе стороны одновременно.
- Страница правил может быть самостоятельной (`rules.html`) или частью SPA (`/rules`).
- Tailwind-тема редактируется в `tailwind.config.js`, базовые стили — в `src/index.css`.
- Чтобы интегрировать реальный чат поддержки, замените `src/components/LiveSupport.tsx` и добавьте API-эндпоинты в `server/src/routes/support.ts`.
