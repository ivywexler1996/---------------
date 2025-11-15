import fs from 'node:fs';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env, isProduction } from './env';
import { authRouter } from './routes/auth';
import { accountRouter } from './routes/account';
import { exchangeRouter } from './routes/exchange';
import { marketsRouter } from './routes/markets';
import { pricesRouter } from './routes/prices';
import { kycRouter } from './routes/kyc';
import { adminRouter } from './routes/admin';
import { supportRouter } from './routes/support';
import { assetsRouter } from './routes/assets';
import { refreshTokenRepository, supportMessageRepository, supportThreadRepository, userRepository } from './db';
import { hashPassword } from './utils/password';

const app = express();

app.set('trust proxy', 1);

const allowedOrigins =
  env.ALLOWED_ORIGIN_LIST.length > 0 ? new Set(env.ALLOWED_ORIGIN_LIST) : undefined;

const normalizeOrigin = (value: string) =>
  value.replace('127.0.0.1', 'localhost').replace('::1', 'localhost');

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        return callback(null, true);
      }
      if (!allowedOrigins) {
        return callback(null, true);
      }
      if (
        allowedOrigins.has(origin) ||
        allowedOrigins.has(normalizeOrigin(origin)) ||
        Array.from(allowedOrigins).some(item => normalizeOrigin(item) === normalizeOrigin(origin))
      ) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  })
);

app.use(
  helmet({
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false
  })
);
app.use(morgan(isProduction ? 'combined' : 'dev'));
app.use(express.json());
app.use(cookieParser());

if (env.STORAGE_DRIVER === 'local') {
  if (!fs.existsSync(env.STORAGE_LOCAL_PATH)) {
    fs.mkdirSync(env.STORAGE_LOCAL_PATH, { recursive: true });
  }
  app.use(env.STORAGE_LOCAL_BASE_URL, express.static(env.STORAGE_LOCAL_PATH));
}

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/auth', authRouter);
app.use('/account', accountRouter);
app.use('/requests', exchangeRouter);
app.use('/markets', marketsRouter);
app.use('/prices', pricesRouter);
app.use('/kyc', kycRouter);
app.use('/admin', adminRouter);
app.use('/support', supportRouter);
app.use('/assets', assetsRouter);

app.use((_req, res) => {
  res.status(404).json({ message: 'Маршрут не найден.' });
});

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[server:error]', err);
  res.status(500).json({ message: 'Внутренняя ошибка сервера.' });
});

const ensureAdminAccount = async () => {
  const email = env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = env.ADMIN_PASSWORD;
  if (!email || !password) {
    return;
  }

  const existing = userRepository.findByEmail(email);
  if (existing) {
    if (existing.role !== 'admin') {
      userRepository.setRole(existing.id, 'admin');
      console.log(`[auth] Promoted existing user ${email} to admin role.`);
    }
    return;
  }

  const passwordHash = await hashPassword(password);
  const created = userRepository.create({
    email,
    passwordHash,
    name: env.ADMIN_NAME ?? 'Administrator',
    role: 'admin'
  });
  console.log(`[auth] Created admin account for ${email}.`);
};

const startServer = async () => {
  try {
    await ensureAdminAccount();
  } catch (error) {
    console.error('[auth] Failed to ensure admin account', error);
  }

  const server = app.listen(env.PORT, () => {
    console.log(`[auth] Server is running on http://localhost:${env.PORT}`);
  });

  setInterval(() => {
    refreshTokenRepository.removeExpired();
  }, 60 * 60 * 1000).unref();

  setInterval(() => {
    const cutoff = Date.now() - env.SUPPORT_CLOSED_THREAD_TTL_MS;
    const removed = supportThreadRepository.removeClosedOlderThan(cutoff);
    if (removed > 0) {
      console.log(`[support] Removed ${removed} closed threads older than TTL.`);
    }
  }, 24 * 60 * 60 * 1000).unref();

  setInterval(() => {
    const now = Date.now();
    supportThreadRepository.listAll().forEach(thread => {
      if (thread.status !== 'open') {
        return;
      }
      const idleMs = now - Date.parse(thread.lastMessageAt);
      if (thread.inactivityStage === 0 && idleMs >= env.SUPPORT_INACTIVITY_REMINDER_1_MS) {
        supportMessageRepository.create({
          threadId: thread.id,
          sender: 'system',
          text: 'Напоминаем о том, что Вы можете вернуться в чат в любое время 👋',
          kind: 'inactivity_reminder_1',
          notify: 'user'
        });
        supportThreadRepository.setInactivityStage(thread.id, 1);
        return;
      }
      if (thread.inactivityStage === 1 && idleMs >= env.SUPPORT_INACTIVITY_REMINDER_2_MS) {
        supportMessageRepository.create({
          threadId: thread.id,
          sender: 'system',
          text: 'Чат скоро будет закрыт автоматически из-за неактивности ⏳\nСпасибо, что обратились к нам! Если появятся новые вопросы — напишите нам в любое время, мы на связи 24/7 💬⚡',
          kind: 'inactivity_reminder_2',
          notify: 'user'
        });
        supportThreadRepository.setInactivityStage(thread.id, 2);
        return;
      }
      if (thread.inactivityStage === 2 && idleMs >= env.SUPPORT_INACTIVITY_AUTO_CLOSE_MS) {
        const closed = supportThreadRepository.autoClose(thread.id) ?? thread;
        supportMessageRepository.create({
          threadId: closed.id,
          sender: 'system',
          text: 'Диалог закрыт. Если появятся новые вопросы — откройте чат снова.',
          kind: 'closed',
          notify: 'user'
        });
        supportMessageRepository.create({
          threadId: closed.id,
          sender: 'system',
          text: `Оцените работу оператора ${closed.agentAlias}. Нам важно ваше мнение!`,
          kind: 'rating_request',
          notify: 'user'
        });
      }
    });
  }, 60 * 1000).unref();

  process.on('SIGINT', () => {
    server.close(() => process.exit(0));
  });
};

void startServer();
