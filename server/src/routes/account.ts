import { Router } from 'express';
import { z } from 'zod';
import { activityRepository, userRepository } from '../db';
import { authenticate, type AuthenticatedRequest } from '../middleware/authenticate';

const router = Router();

const preferencesSchema = z.object({
  productUpdates: z.boolean().optional(),
  securityAlerts: z.boolean().optional(),
});

router.get('/preferences', authenticate, (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const user = userRepository.findById(authReq.user.id);
  if (!user) {
    return res.status(404).json({ message: 'Пользователь не найден.' });
  }
  return res.json({ preferences: user.preferences });
});

router.put('/preferences', authenticate, (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const parsed = preferencesSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Некорректные настройки', issues: parsed.error.issues });
  }

  const updated = userRepository.updatePreferences(authReq.user.id, parsed.data);
  if (!updated) {
    return res.status(404).json({ message: 'Пользователь не найден.' });
  }

  activityRepository.add({
    userId: updated.id,
    kind: 'profile',
    action: 'preferences_updated',
    metadata: parsed.data,
    ipAddress: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null,
  });

  return res.json({ preferences: updated.preferences });
});

router.get('/activity', authenticate, (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const limitParam = req.query.limit;
  const cursorParam = req.query.cursor;

  const limitRaw = typeof limitParam === 'string'
    ? limitParam
    : Array.isArray(limitParam) && typeof limitParam[0] === 'string'
      ? limitParam[0]
      : undefined;
  const limitParsed = limitRaw ? Number.parseInt(limitRaw, 10) : undefined;

  const cursorRaw = typeof cursorParam === 'string'
    ? cursorParam
    : Array.isArray(cursorParam) && typeof cursorParam[0] === 'string'
      ? cursorParam[0]
      : undefined;

  const { items, nextCursor } = activityRepository.listByUserId(authReq.user.id, {
    limit: Number.isFinite(limitParsed) ? limitParsed : undefined,
    cursor: cursorRaw,
  });

  return res.json({ items, nextCursor });
});

export const accountRouter = router;
