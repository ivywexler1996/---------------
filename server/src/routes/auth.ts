import fs from 'node:fs';
import path from 'node:path';
import type { Express, Request } from 'express';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import multer, { type FileFilterCallback } from 'multer';
import sharp from 'sharp';
import {
  userRepository,
  refreshTokenRepository,
  activityRepository,
  toPublicUser,
  computeRefreshTokenHash
} from '../db';
import { hashPassword, verifyPassword } from '../utils/password';
import {
  issueTokenPair,
  refreshCookieOptions,
  rotateRefreshToken,
  logoutByRefreshToken
} from '../services/tokenService';
import { authenticate, type AuthenticatedRequest } from '../middleware/authenticate';
import type { ActivityRecord } from '../types';
import { generateAvatarObjectKey, storage } from '../storage';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false
});

const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(6, 'Пароль должен содержать не менее 6 символов.'),
  name: z.string().trim().min(1).max(160).optional()
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1)
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  phone: z.string().trim().min(6).max(40).optional().nullable(),
  company: z.string().trim().max(160).optional().nullable()
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Укажите текущий пароль.'),
  newPassword: z.string().min(6, 'Новый пароль должен содержать не менее 6 символов.')
});

const getContext = (req: any) => ({
  userAgent: req.get('user-agent') ?? null,
  ipAddress: req.ip ?? null
});

const logActivity = (
  req: Request,
  userId: string,
  kind: ActivityRecord['kind'],
  action: string,
  metadata?: Record<string, unknown> | null
) => {
  activityRepository.add({
    userId,
    kind,
    action,
    metadata: metadata ?? null,
    ipAddress: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null,
  });
};

const allowedAvatarTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

const isStorageKey = (value: string) => {
  if (!value) return false;
  if (value.startsWith('http://') || value.startsWith('https://')) return false;
  if (value.startsWith('/')) return false;
  if (value.startsWith('uploads/')) return false;
  return true;
};

const deleteAvatarAsset = async (value: string | null) => {
  if (!value) return;
  if (isStorageKey(value)) {
    await storage.delete(value).catch(() => {});
    return;
  }
  const normalized = value.startsWith('/') ? value.slice(1) : value;
  const absolute = path.join(process.cwd(), normalized);
  await fs.promises.unlink(absolute).catch(() => {});
};

const buildAvatarFilename = (originalName: string) => {
  const baseName = path.parse(originalName).name
    .replace(/[^a-zA-Z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
  return `${Date.now()}-${baseName || 'avatar'}.webp`;
};

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
  fileFilter: (req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
    if (allowedAvatarTypes.has(file.mimetype)) {
      cb(null, true);
    } else {
      (req as any).fileValidationError = 'Допустимые форматы: JPG, PNG, WebP.';
      cb(null, false);
    }
  },
});

router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const { email, password, name } = registerSchema.parse(req.body);

    const existing = userRepository.findByEmail(email);
    if (existing) {
      return res.status(409).json({ message: 'Пользователь с таким email уже существует.' });
    }

    const passwordHash = await hashPassword(password);
    const user = userRepository.create({ email, passwordHash, name: name ?? null });
    refreshTokenRepository.removeExpired();

    const tokens = issueTokenPair(user, getContext(req));

    res
      .cookie('refreshToken', tokens.refreshToken, refreshCookieOptions)
      .status(201)
      .json({
        user: tokens.user,
        accessToken: tokens.accessToken,
        accessTokenExpiresAt: tokens.accessTokenExpiresAt,
        refreshTokenExpiresAt: tokens.refreshTokenExpiresAt
      });
    logActivity(req, user.id, 'auth', 'account_created');
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Некорректные данные', issues: error.issues });
    }
    return next(error);
  }
});

router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const user = userRepository.findByEmail(email);
    if (!user) {
      return res.status(401).json({ message: 'Неверный email или пароль.' });
    }

    const isValid = await verifyPassword(user.passwordHash, password);
    if (!isValid) {
      return res.status(401).json({ message: 'Неверный email или пароль.' });
    }

    if (user.status === 'banned') {
      return res.status(403).json({ message: 'Аккаунт временно заблокирован. Обратитесь в поддержку.' });
    }

    refreshTokenRepository.removeExpired();
    refreshTokenRepository.revokeByUserId(user.id);

    const tokens = issueTokenPair(user, getContext(req));

    res
      .cookie('refreshToken', tokens.refreshToken, refreshCookieOptions)
      .json({
        user: tokens.user,
        accessToken: tokens.accessToken,
        accessTokenExpiresAt: tokens.accessTokenExpiresAt,
        refreshTokenExpiresAt: tokens.refreshTokenExpiresAt
      });
    logActivity(req, user.id, 'auth', 'login_success');
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Некорректные данные', issues: error.issues });
    }
    return next(error);
  }
});

router.post('/refresh', authLimiter, (req, res) => {
  const refreshToken = req.cookies?.refreshToken;
  if (!refreshToken) {
    return res.status(401).json({ message: 'Отсутствует refresh токен.' });
  }

  refreshTokenRepository.removeExpired();
  const result = rotateRefreshToken(refreshToken, getContext(req));
  if (!result) {
    res.clearCookie('refreshToken', refreshCookieOptions);
    return res.status(401).json({ message: 'Токен обновления недействителен или просрочен.' });
  }

  res
    .cookie('refreshToken', result.refreshToken, refreshCookieOptions)
    .json({
      user: result.user,
      accessToken: result.accessToken,
      accessTokenExpiresAt: result.accessTokenExpiresAt,
      refreshTokenExpiresAt: result.refreshTokenExpiresAt
    });
});

router.post('/logout', authLimiter, (req, res) => {
  const rawToken = req.cookies?.refreshToken;
  const refreshToken = Array.isArray(rawToken) ? rawToken[0] : rawToken;
  let userId: string | null = null;
  if (typeof refreshToken === 'string' && refreshToken.length > 0) {
    const record = refreshTokenRepository.findValidByToken(refreshToken);
    if (record) {
      userId = record.userId;
    }
  }
  if (typeof refreshToken === 'string' && refreshToken.length > 0) {
    logoutByRefreshToken(refreshToken);
  }
  res.clearCookie('refreshToken', refreshCookieOptions);
  if (userId) {
    logActivity(req, userId, 'auth', 'logout');
  }
  return res.status(204).send();
});

router.get('/sessions', authLimiter, authenticate, (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const rawToken = req.cookies?.refreshToken;
  const refreshToken = Array.isArray(rawToken) ? rawToken[0] : rawToken;
  const currentHash = typeof refreshToken === 'string' && refreshToken.length > 0
    ? computeRefreshTokenHash(refreshToken)
    : null;
  const sessions = refreshTokenRepository.listActiveByUserId(authReq.user.id).map(session => ({
    id: session.id,
    createdAt: session.createdAt,
    expiresAt: session.expiresAt,
    ipAddress: session.ipAddress ?? null,
    userAgent: session.userAgent ?? null,
    current: currentHash ? session.tokenHash === currentHash : false,
  }));
  return res.json({ sessions });
});

router.delete('/sessions', authLimiter, authenticate, (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const rawToken = req.cookies?.refreshToken;
  const refreshToken = Array.isArray(rawToken) ? rawToken[0] : rawToken;
  const hashesToKeep = new Set<string>();
  if (typeof refreshToken === 'string' && refreshToken.length > 0) {
    hashesToKeep.add(computeRefreshTokenHash(refreshToken));
  }
  refreshTokenRepository.revokeAllExcept(authReq.user.id, hashesToKeep);
  if (!refreshToken) {
    res.clearCookie('refreshToken', refreshCookieOptions);
  }
  logActivity(req, authReq.user.id, 'security', 'sessions_revoked', {
    preservedCurrent: hashesToKeep.size > 0,
  });
  return res.status(204).send();
});

router.delete('/sessions/:id', authLimiter, authenticate, (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const { id: sessionId } = req.params as { id: string };
  const session = refreshTokenRepository.findById(sessionId);
  if (!session || session.userId !== authReq.user.id) {
    return res.status(404).json({ message: 'Сессия не найдена.' });
  }
  refreshTokenRepository.revokeById(session.id);
  const rawToken = req.cookies?.refreshToken;
  const refreshToken = Array.isArray(rawToken) ? rawToken[0] : rawToken;
  if (typeof refreshToken === 'string' && refreshToken.length > 0) {
    const currentHash = computeRefreshTokenHash(refreshToken);
    if (currentHash === session.tokenHash) {
      res.clearCookie('refreshToken', refreshCookieOptions);
    }
  }
  logActivity(req, authReq.user.id, 'security', 'session_revoked', {
    sessionId: session.id,
  });
  return res.status(204).send();
});

router.get('/me', authenticate, (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const user = toPublicUser(authReq.user);
  return res.json({ user });
});

router.patch('/profile', authLimiter, authenticate, (req, res, next) => {
  try {
    const payload = updateProfileSchema.parse(req.body);
    const authReq = req as AuthenticatedRequest;
    const updated = userRepository.updateProfile(authReq.user.id, {
      name: payload.name ?? undefined,
      phone: payload.phone ?? undefined,
      company: payload.company ?? undefined
    });
    if (!updated) {
      return res.status(404).json({ message: 'Пользователь не найден.' });
    }
    logActivity(req, updated.id, 'profile', 'profile_updated', {
      changed: Object.keys(payload),
    });
    return res.json({ user: toPublicUser(updated) });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Некорректные данные профиля', issues: error.issues });
    }
    return next(error);
  }
});

router.post('/avatar', authLimiter, authenticate, avatarUpload.single('avatar'), async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  if ((req as any).fileValidationError) {
    return res.status(400).json({ message: (req as any).fileValidationError });
  }
  const file = (req as Request & { file?: Express.Multer.File }).file;
  if (!file) {
    return res.status(400).json({ message: 'Файл не загружен.' });
  }

  const user = userRepository.findById(authReq.user.id);
  if (!user) {
    return res.status(404).json({ message: 'Пользователь не найден.' });
  }

  let processed: Buffer;
  try {
    processed = await sharp(file.buffer)
      .rotate()
      .resize(512, 512, { fit: 'cover' })
      .toFormat('webp', { quality: 85 })
      .toBuffer();
  } catch (error) {
    console.error('[avatar] Failed to process image', error);
    return res.status(400).json({ message: 'Не удалось обработать изображение.' });
  }

  const key = generateAvatarObjectKey(user.id, buildAvatarFilename(file.originalname));
  await storage.upload({
    key,
    contentType: 'image/webp',
    body: processed,
    visibility: 'public'
  });

  if (user.avatarUrl) {
    await deleteAvatarAsset(user.avatarUrl);
  }

  const updated = userRepository.updateAvatar(user.id, key);
  if (!updated) {
    return res.status(500).json({ message: 'Не удалось обновить аватар.' });
  }

  logActivity(req, updated.id, 'profile', 'avatar_updated');

  return res.json({ user: toPublicUser(updated) });
});

router.delete('/avatar', authLimiter, authenticate, async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const user = userRepository.findById(authReq.user.id);
  if (!user) {
    return res.status(404).json({ message: 'Пользователь не найден.' });
  }

  if (user.avatarUrl) {
    await deleteAvatarAsset(user.avatarUrl).catch(() => {});
  }

  const updated = userRepository.updateAvatar(user.id, null);
  if (!updated) {
    return res.status(500).json({ message: 'Не удалось обновить профиль.' });
  }

  logActivity(req, updated.id, 'profile', 'avatar_deleted');
  return res.json({ user: toPublicUser(updated) });
});

router.post('/change-password', authLimiter, authenticate, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
    const authReq = req as AuthenticatedRequest;
    const user = userRepository.findById(authReq.user.id);
    if (!user) {
      return res.status(404).json({ message: 'Пользователь не найден.' });
    }

    const isCurrentValid = await verifyPassword(user.passwordHash, currentPassword);
    if (!isCurrentValid) {
      return res.status(401).json({ message: 'Текущий пароль указан неверно.' });
    }

    const passwordHash = await hashPassword(newPassword);
    const updated = userRepository.updatePassword(user.id, passwordHash);
    if (!updated) {
      return res.status(500).json({ message: 'Не удалось обновить пароль.' });
    }

    refreshTokenRepository.revokeByUserId(user.id);
    const tokens = issueTokenPair(updated, getContext(req));

    res
      .cookie('refreshToken', tokens.refreshToken, refreshCookieOptions)
      .json({
        user: tokens.user,
        accessToken: tokens.accessToken,
        accessTokenExpiresAt: tokens.accessTokenExpiresAt,
        refreshTokenExpiresAt: tokens.refreshTokenExpiresAt
      });
    logActivity(req, updated.id, 'security', 'password_changed');
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Некорректные данные пароля', issues: error.issues });
    }
    return next(error);
  }
});

export const authRouter = router;
