import { config } from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3001),
  DATABASE_FILE: z.string().min(1).default('./data/auth-db.json'),
  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET should be at least 16 characters long'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET should be at least 16 characters long'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('30d'),
  FRONTEND_URL: z.string().optional(),
  ALLOWED_ORIGINS: z.string().optional(),
  COINGECKO_API_URL: z.string().url().default('https://api.coingecko.com/api/v3/coins/markets'),
  COINGECKO_SIMPLE_PRICE_URL: z.string().url().default('https://api.coingecko.com/api/v3/simple/price'),
  COINGECKO_API_KEY: z.string().optional(),
  MARKETS_CACHE_TTL_MS: z.coerce.number().int().positive().default(120000),
  PRICES_CACHE_TTL_MS: z.coerce.number().int().positive().default(60000),
  ADMIN_EMAIL: z.string().email().optional(),
  ADMIN_PASSWORD: z.string().min(8).optional(),
  ADMIN_NAME: z.string().optional(),
  ADMIN_FRONTEND_URL: z.string().url().optional(),
  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  STORAGE_LOCAL_PATH: z.string().default('./uploads'),
  STORAGE_LOCAL_BASE_URL: z.string().default('/uploads'),
  STORAGE_SIGNED_URL_EXPIRES_IN: z.coerce.number().int().positive().default(300),
  STORAGE_PUBLIC_BASE_URL: z.string().optional(),
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().optional(),
  S3_ENDPOINT: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_FORCE_PATH_STYLE: z
    .union([
      z.string().transform(value => value === 'true'),
      z.boolean()
    ])
    .optional(),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_SUPPORT_CHAT_ID: z.string().optional(),
  SUPPORT_CLOSED_THREAD_TTL_DAYS: z.coerce.number().int().positive().default(30),
  SUPPORT_INACTIVITY_REMINDER_1_MS: z.coerce.number().int().positive().default(10 * 60 * 1000),
  SUPPORT_INACTIVITY_REMINDER_2_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  SUPPORT_INACTIVITY_AUTO_CLOSE_MS: z.coerce.number().int().positive().default(20 * 60 * 1000)
});

const rawEnv = envSchema.parse(process.env);

const resolveDatabasePath = (input: string) => {
  const trimmed = input.trim();
  const relative = trimmed.startsWith('file:') ? trimmed.slice(5) : trimmed;
  return path.isAbsolute(relative) ? relative : path.resolve(process.cwd(), relative);
};

const parseOrigins = () => {
  const origins = new Set<string>();
  if (rawEnv.FRONTEND_URL) {
    origins.add(rawEnv.FRONTEND_URL);
  }
  if (rawEnv.ADMIN_FRONTEND_URL) {
    origins.add(rawEnv.ADMIN_FRONTEND_URL);
  }
  if (rawEnv.ALLOWED_ORIGINS) {
    rawEnv.ALLOWED_ORIGINS.split(',')
      .map(origin => origin.trim())
      .filter(Boolean)
      .forEach(origin => origins.add(origin));
  }
  return Array.from(origins);
};

const normalizeLocalPath = (input: string) => {
  const trimmed = input.trim();
  return path.isAbsolute(trimmed) ? trimmed : path.resolve(process.cwd(), trimmed);
};

if (rawEnv.STORAGE_DRIVER === 's3' && !rawEnv.S3_BUCKET) {
  throw new Error('S3_BUCKET is required when STORAGE_DRIVER is set to "s3".');
}

export const env = {
  ...rawEnv,
  DATABASE_PATH: resolveDatabasePath(rawEnv.DATABASE_FILE),
  ALLOWED_ORIGIN_LIST: parseOrigins(),
  STORAGE_LOCAL_PATH: normalizeLocalPath(rawEnv.STORAGE_LOCAL_PATH),
  STORAGE_LOCAL_BASE_URL: rawEnv.STORAGE_LOCAL_BASE_URL,
  STORAGE_SIGNED_URL_EXPIRES_IN: rawEnv.STORAGE_SIGNED_URL_EXPIRES_IN,
  STORAGE_PUBLIC_BASE_URL: rawEnv.STORAGE_PUBLIC_BASE_URL ?? null,
  S3_FORCE_PATH_STYLE: typeof rawEnv.S3_FORCE_PATH_STYLE === 'boolean' ? rawEnv.S3_FORCE_PATH_STYLE : false,
  SUPPORT_CLOSED_THREAD_TTL_MS: rawEnv.SUPPORT_CLOSED_THREAD_TTL_DAYS * 24 * 60 * 60 * 1000,
  SUPPORT_INACTIVITY_REMINDER_1_MS: rawEnv.SUPPORT_INACTIVITY_REMINDER_1_MS,
  SUPPORT_INACTIVITY_REMINDER_2_MS: rawEnv.SUPPORT_INACTIVITY_REMINDER_2_MS,
  SUPPORT_INACTIVITY_AUTO_CLOSE_MS: rawEnv.SUPPORT_INACTIVITY_AUTO_CLOSE_MS
};

export const isProduction = env.NODE_ENV === 'production';
