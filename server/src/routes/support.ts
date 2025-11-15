import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { notifySupport } from '../services/telegramService';
import {
  supportThreadRepository,
  supportMessageRepository
} from '../db';
import { authenticate, type AuthenticatedRequest } from '../middleware/authenticate';

const router = Router();

const limiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false
});

const telegramRegex = /^@?[A-Za-z0-9_]{5,}$/u;

const contactSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    telegram: z
      .string()
      .trim()
      .optional()
      .refine(value => !value || telegramRegex.test(value), {
        message: 'Укажите корректный Telegram (@username).'
      }),
    email: z.string().trim().toLowerCase().email().optional(),
    message: z.string().trim().min(10).max(250)
  })
  .refine(value => Boolean(value.telegram || value.email), {
    message: 'Укажите Telegram или email для связи.'
  });

const messageSchema = z.object({
  text: z.string().trim().min(1, 'Сообщение не может быть пустым.').max(2000, 'Сообщение слишком длинное.')
});

const ratingSchema = z.object({
  score: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional()
});

const serializeThread = (thread: NonNullable<ReturnType<typeof supportThreadRepository.findById>>) => ({
  id: thread.id,
  userId: thread.userId,
  status: thread.status,
  createdAt: thread.createdAt,
  updatedAt: thread.updatedAt,
  lastMessageAt: thread.lastMessageAt,
  unreadForUser: thread.unreadForUser,
  unreadForAdmin: thread.unreadForAdmin,
  agentAlias: thread.agentAlias,
  contactName: thread.contactName,
  contactEmail: thread.contactEmail,
  contactTelegram: thread.contactTelegram,
  joinedByAdminId: thread.joinedByAdminId,
  joinedAt: thread.joinedAt,
  closedByAdminId: thread.closedByAdminId,
  closedAt: thread.closedAt,
  ratingScore: thread.ratingScore,
  ratingComment: thread.ratingComment,
  ratedAt: thread.ratedAt
});

const sendSystemMessage = (
  thread: NonNullable<ReturnType<typeof supportThreadRepository.findById>>,
  kind: 'welcome' | 'queued' | 'agent_joined' | 'closed' | 'rating_request',
  text: string
) => {
  supportMessageRepository.create({
    threadId: thread.id,
    sender: 'system',
    text,
    kind,
    notify: 'user'
  });
};

const ensureWelcomeMessage = (thread: NonNullable<ReturnType<typeof supportThreadRepository.findById>>) => {
  if (!supportMessageRepository.hasMessageOfKind(thread.id, 'welcome')) {
    sendSystemMessage(
      thread,
      'welcome',
      'Здравствуйте! Пожалуйста, подробно опишите Ваш запрос ✍️'
    );
  }
};

const ensureQueuedMessage = (thread: NonNullable<ReturnType<typeof supportThreadRepository.findById>>) => {
  if (!supportMessageRepository.hasMessageOfKind(thread.id, 'queued')) {
    sendSystemMessage(
      thread,
      'queued',
      'Наша команда с удовольствием вам поможет. Наше среднее время ответа: менее 2 минут.'
    );
  }
};

router.post('/contact', limiter, async (req, res) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Некорректные данные', issues: parsed.error.issues });
  }

  const payload = parsed.data;

  const thread = supportThreadRepository.create({
    userId: null,
    contactName: payload.name,
    contactEmail: payload.email ?? null,
    contactTelegram: payload.telegram ?? null
  });

  supportMessageRepository.create({
    threadId: thread.id,
    sender: 'user',
    authorId: null,
    text: payload.message,
    notify: 'admin'
  });
  ensureWelcomeMessage(thread);
  ensureQueuedMessage(thread);

  void notifySupport.contactForm({
    name: payload.name,
    telegram: payload.telegram,
    email: payload.email,
    message: payload.message
  });

  return res.status(202).json({ message: 'Спасибо! Мы получили ваше сообщение.' });
});

router.use(authenticate);


router.get('/threads', (req, res) => {
  const authReq = req as unknown as AuthenticatedRequest;
  const threads = supportThreadRepository.listByUserId(authReq.user.id).map(serializeThread);
  res.json({ threads });
});

router.post('/threads', (req, res) => {
  const authReq = req as unknown as AuthenticatedRequest;
  const thread = supportThreadRepository.getOrCreateForUser({
    userId: authReq.user.id,
    contactName: authReq.user.name ?? authReq.user.email,
    contactEmail: authReq.user.email
  });
  ensureWelcomeMessage(thread);
  res.json({ thread: serializeThread(thread) });
});

router.get('/threads/:id', (req, res) => {
  const authReq = req as unknown as AuthenticatedRequest;
  const { id } = req.params as { id: string };
  const thread = supportThreadRepository.findById(id);
  if (!thread || thread.userId !== authReq.user.id) {
    return res.status(404).json({ message: 'Чат не найден.' });
  }
  res.json({ thread: serializeThread(thread) });
});

router.get('/threads/:id/messages', (req, res) => {
  const authReq = req as unknown as AuthenticatedRequest;
  const { id } = req.params as { id: string };
  const thread = supportThreadRepository.findById(id);
  if (!thread || thread.userId !== authReq.user.id) {
    return res.status(404).json({ message: 'Чат не найден.' });
  }
  const since = typeof req.query.since === 'string' ? req.query.since : undefined;
  const messages = supportMessageRepository.listByThreadId(thread.id, { since: since ?? null });
  return res.json({ messages });
});

router.post('/threads/:id/messages', (req, res) => {
  const authReq = req as unknown as AuthenticatedRequest;
  const { id } = req.params as { id: string };
  const thread = supportThreadRepository.findById(id);
  if (!thread || thread.userId !== authReq.user.id) {
    return res.status(404).json({ message: 'Чат недоступен.' });
  }
  if (thread.status === 'closed') {
    const replacement = supportThreadRepository.create({
      userId: authReq.user.id,
      contactName: thread.contactName ?? authReq.user.name ?? authReq.user.email,
      contactEmail: thread.contactEmail ?? authReq.user.email,
      contactTelegram: thread.contactTelegram ?? null
    });
    ensureWelcomeMessage(replacement);
    const message = supportMessageRepository.create({
      threadId: replacement.id,
      sender: 'user',
      authorId: authReq.user.id,
      text: messageSchema.parse(req.body).text,
      notify: 'admin'
    });
    ensureQueuedMessage(replacement);
    return res.status(201).json({ message, thread: serializeThread(replacement) });
  }
  const parsed = messageSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Некорректное сообщение', issues: parsed.error.issues });
  }
  const message = supportMessageRepository.create({
    threadId: thread.id,
    sender: 'user',
    authorId: authReq.user.id,
    text: parsed.data.text,
    notify: 'admin'
  });
  ensureQueuedMessage(thread);
  if (
    thread.joinedByAdminId &&
    !supportMessageRepository.hasMessageOfKind(thread.id, 'agent_joined') &&
    supportMessageRepository.countBySender(thread.id, 'user') > 0
  ) {
    supportMessageRepository.create({
      threadId: thread.id,
      sender: 'admin',
      authorId: thread.joinedByAdminId,
      text: `Здравствуйте! Я ${thread.agentAlias} из службы поддержки AstrumBit`,
      kind: 'agent_joined',
      notify: 'user'
    });
  }
  return res.status(201).json({ message });
});

router.patch('/threads/:id/read', (req, res) => {
  const authReq = req as unknown as AuthenticatedRequest;
  const { id } = req.params as { id: string };
  const thread = supportThreadRepository.findById(id);
  if (!thread || thread.userId !== authReq.user.id) {
    return res.status(404).json({ message: 'Чат не найден.' });
  }
  const updated = supportThreadRepository.markRead(thread.id, 'user');
  return res.json({ thread: serializeThread(updated ?? thread) });
});

router.patch('/threads/:id/rating', (req, res) => {
  const authReq = req as unknown as AuthenticatedRequest;
  const { id } = req.params as { id: string };
  const thread = supportThreadRepository.findById(id);
  if (!thread || thread.userId !== authReq.user.id) {
    return res.status(404).json({ message: 'Чат не найден.' });
  }
  if (thread.status !== 'closed') {
    return res.status(400).json({ message: 'Оценка доступна после закрытия чата.' });
  }
  if (thread.ratingScore) {
    return res.status(400).json({ message: 'Оценка уже оставлена.' });
  }
  const parsed = ratingSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Некорректная оценка', issues: parsed.error.issues });
  }
  const updated = supportThreadRepository.setRating(thread.id, {
    score: parsed.data.score,
    comment: parsed.data.comment ?? null
  });
  return res.json({ thread: serializeThread(updated ?? thread) });
});

export const supportRouter = router;
