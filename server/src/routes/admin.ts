import { Router } from 'express';
import { z } from 'zod';
import {
  activityRepository,
  assetOverrideRepository,
  customAssetRepository,
  deleteUserCascade,
  documentRepository,
  exchangeRequestRepository,
  refreshTokenRepository,
  supportMessageRepository,
  supportThreadRepository,
  supportFolderRepository,
  toPublicUser,
  userRepository,
  verificationRepository
} from '../db';
import { authenticateAdmin, type AuthenticatedRequest } from '../middleware/authenticate';
import { getObjectUrl, storage } from '../storage';
import { notifySupport } from '../services/telegramService';
import { findRuntimeAssetById, getBaseAssetById, listRuntimeAssets } from '../services/assetService';
import { env } from '../env';

const router = Router();

const REQUEST_STATUS_VALUES = ['pending', 'approved', 'rejected', 'completed', 'cancelled', 'failed'] as const;
const COINGECKO_API_BASE = 'https://api.coingecko.com/api/v3';

const buildCoingeckoHeaders = () => {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (env.COINGECKO_API_KEY) {
    headers['x-cg-demo-api-key'] = env.COINGECKO_API_KEY;
  }
  return headers;
};

const slugify = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'asset';

const buildAssetId = (symbol: string, network: string) => `${slugify(symbol)}-${slugify(network)}`;

const isStorageKey = (value: string | null | undefined) => {
  if (!value) return false;
  if (value.startsWith('http://') || value.startsWith('https://')) return false;
  if (value.startsWith('/')) return false;
  return true;
};

const deleteStorageObject = async (key: string | null | undefined) => {
  if (!isStorageKey(key ?? null)) {
    return;
  }
  await storage.delete(key as string).catch(() => {});
};

const kycQuerySchema = z.object({
  status: z.enum(['not_started', 'pending', 'approved', 'rejected']).optional()
});

router.get('/kyc', authenticateAdmin, async (req, res) => {
  const parsed = kycQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Некорректные параметры запроса', issues: parsed.error.issues });
  }

  const verifications = verificationRepository.listByStatus(parsed.data.status ?? null);
  const result = await Promise.all(
    verifications.map(async record => {
      const user = userRepository.findById(record.userId);
      if (!user) {
        return null;
      }
      const documentsRaw = documentRepository.listByUserId(record.userId);
      const documents = await Promise.all(
        documentsRaw.map(async document => ({
          ...document,
          url: await getObjectUrl(document.storageKey)
        }))
      );
      return {
        user: toPublicUser(user),
        verification: record,
        documents
      };
    })
  );

  return res.json({ entries: result.filter(Boolean) });
});

const updateKycStatusSchema = z.object({
  status: z.enum(['approved', 'rejected']),
  note: z.string().trim().max(500).optional()
});

router.post('/kyc/:userId/status', authenticateAdmin, async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const { userId } = req.params as { userId: string };
  const parsed = updateKycStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Некорректный статус', issues: parsed.error.issues });
  }

  const user = userRepository.findById(userId);
  if (!user) {
    return res.status(404).json({ message: 'Пользователь не найден.' });
  }

  const verification = verificationRepository.setStatus(userId, parsed.data.status, parsed.data.note ?? null);

  activityRepository.add({
    userId: user.id,
    kind: 'kyc',
    action: 'verification_status_updated',
    metadata: {
      status: verification.status,
      note: verification.note ?? null,
      updatedBy: authReq.user.id
    },
    ipAddress: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null
  });

  const documentsRaw = documentRepository.listByUserId(user.id);
  const documents = await Promise.all(
    documentsRaw.map(async document => ({
      ...document,
      url: await getObjectUrl(document.storageKey)
    }))
  );

  void notifySupport.kycStatusChanged({
    userEmail: user.email,
    status: verification.status,
    note: verification.note ?? null
  });

  return res.json({
    user: toPublicUser(user),
    verification,
    documents
  });
});

const requestsQuerySchema = z.object({
  status: z.string().trim().optional(),
  email: z.string().trim().min(2).optional(),
  fromToken: z.string().trim().min(1).optional(),
  toToken: z.string().trim().min(1).optional(),
  minAmount: z.coerce.number().nonnegative().optional(),
  maxAmount: z.coerce.number().nonnegative().optional(),
  fromDate: z.string().datetime().optional(),
  toDate: z.string().datetime().optional()
});

const updateAssetSchema = z.object({
  depositAddress: z.union([z.string().trim().min(4).max(256), z.literal(''), z.null()]).optional(),
  active: z.boolean().optional()
});

const assetSearchSchema = z.object({
  query: z.string().trim().min(2, 'Введите минимум 2 символа для поиска.'),
  limit: z.coerce.number().int().min(1).max(20).optional()
});

const createAssetSchema = z.object({
  symbol: z.string().trim().min(2).max(16),
  name: z.string().trim().min(2).max(120),
  network: z.string().trim().min(2).max(60),
  networkLabel: z.string().trim().min(2).max(60),
  decimals: z.coerce.number().int().min(0).max(30),
  coingeckoId: z.string().trim().min(1).max(120),
  minAmount: z.coerce.number().positive(),
  serviceFeeBps: z.coerce.number().int().min(0).max(10_000),
  networkFee: z.coerce.number().min(0),
  depositAddress: z.string().trim().min(4).max(256),
  image: z.string().trim().url(),
  iconScale: z.coerce.number().positive().max(2).optional(),
  active: z.boolean().optional()
});

const searchCoins = async (query: string) => {
  const url = new URL(`${COINGECKO_API_BASE}/search`);
  url.searchParams.set('query', query);
  const response = await fetch(url, { headers: buildCoingeckoHeaders() });
  if (!response.ok) {
    throw new Error(`CoinGecko search responded with ${response.status}`);
  }
  const payload = await response.json();
  return Array.isArray(payload.coins) ? payload.coins : [];
};

const ensureCoinExists = async (id: string) => {
  const normalizedId = id.trim().toLowerCase();
  const url = new URL(`${COINGECKO_API_BASE}/coins/${encodeURIComponent(normalizedId)}`);
  url.searchParams.set('localization', 'false');
  url.searchParams.set('tickers', 'false');
  url.searchParams.set('market_data', 'false');
  url.searchParams.set('community_data', 'false');
  url.searchParams.set('developer_data', 'false');
  url.searchParams.set('sparkline', 'false');
  const response = await fetch(url, { headers: buildCoingeckoHeaders() });
  if (!response.ok) {
    throw new Error(`CoinGecko coin lookup failed with ${response.status}`);
  }
};

const banUserSchema = z.object({
  reason: z.string().trim().max(500).optional()
});

router.get('/requests', authenticateAdmin, (req, res) => {
  const parsed = requestsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Некорректные параметры запроса', issues: parsed.error.issues });
  }

  const {
    status,
    email,
    fromToken,
    toToken,
    minAmount,
    maxAmount,
    fromDate,
    toDate
  } = parsed.data;

  const emailNeedle = email?.toLowerCase() ?? null;
  const fromTokenNeedle = fromToken?.toLowerCase() ?? null;
  const toTokenNeedle = toToken?.toLowerCase() ?? null;
  const fromTs = fromDate ? Date.parse(fromDate) : NaN;
  const toTs = toDate ? Date.parse(toDate) : NaN;

  const requests = exchangeRequestRepository
    .listAll(status ?? null)
    .filter(request => {
      if (emailNeedle && !request.email.toLowerCase().includes(emailNeedle)) {
        return false;
      }
      if (fromTokenNeedle && request.from_token.toLowerCase() !== fromTokenNeedle) {
        return false;
      }
      if (toTokenNeedle && request.to_token.toLowerCase() !== toTokenNeedle) {
        return false;
      }
      if (typeof minAmount === 'number' && request.from_amount < minAmount) {
        return false;
      }
      if (typeof maxAmount === 'number' && request.from_amount > maxAmount) {
        return false;
      }
      const createdAtTs = Date.parse(request.createdAt);
      if (!Number.isNaN(fromTs) && createdAtTs < fromTs) {
        return false;
      }
      if (!Number.isNaN(toTs) && createdAtTs > toTs) {
        return false;
      }
      return true;
    })
    .map(request => {
      const user = request.userId ? userRepository.findById(request.userId) : null;
      return {
        request,
        user: user ? toPublicUser(user) : null
      };
    });

  return res.json({ requests });
});

router.get('/assets', authenticateAdmin, (_req, res) => {
  const assets = listRuntimeAssets({ includeInactive: true }).map(asset => {
    const base = getBaseAssetById(asset.id);
    return {
      ...asset,
      defaultDepositAddress: base?.depositAddress ?? asset.depositAddress
    };
  });
  return res.json({ assets });
});

router.get('/asset-catalog/search', authenticateAdmin, async (req, res) => {
  const parsed = assetSearchSchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Некорректные параметры', issues: parsed.error.issues });
  }
  try {
    const coins = await searchCoins(parsed.data.query);
    const limit = parsed.data.limit ?? 10;
    const normalized = coins.slice(0, limit).map((coin: any) => ({
      id: coin.id,
      symbol: (coin.symbol ?? '').toUpperCase(),
      name: coin.name ?? coin.id,
      image: coin.large ?? coin.thumb ?? '',
      marketCapRank: typeof coin.market_cap_rank === 'number' ? coin.market_cap_rank : null
    }));
    return res.json({ coins: normalized });
  } catch (error) {
    console.error('[admin] CoinGecko search failed', error);
    return res.status(502).json({ message: 'Не удалось выполнить поиск токенов. Попробуйте позже.' });
  }
});

router.post('/assets', authenticateAdmin, async (req, res) => {
  const parsed = createAssetSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Некорректные параметры', issues: parsed.error.issues });
  }
  const payload = parsed.data;
  const assetId = buildAssetId(payload.symbol, payload.network);

  if (getBaseAssetById(assetId)) {
    return res.status(409).json({ message: 'Актив с такими параметрами уже существует.' });
  }
  if (customAssetRepository.findById(assetId)) {
    return res.status(409).json({ message: 'Актив с такими параметрами уже добавлен.' });
  }

  const existing = listRuntimeAssets({ includeInactive: true }).find(
    asset => asset.coingeckoId.toLowerCase() === payload.coingeckoId.toLowerCase() && asset.networkLabel.toLowerCase() === payload.networkLabel.toLowerCase()
  );
  if (existing) {
    return res.status(409).json({ message: 'Сеть для этого токена уже настроена.' });
  }

  try {
    await ensureCoinExists(payload.coingeckoId);
  } catch (error) {
    console.warn('[admin] Coin check failed', error);
    return res.status(400).json({ message: 'CoinGecko не подтвердил существование токена с указанным ID.' });
  }

  customAssetRepository.create({
    id: assetId,
    symbol: payload.symbol.trim().toUpperCase(),
    name: payload.name.trim(),
    network: payload.network.trim().toLowerCase(),
    networkLabel: payload.networkLabel.trim(),
    decimals: payload.decimals,
    coingeckoId: payload.coingeckoId.trim(),
    minAmount: payload.minAmount,
    serviceFeeBps: payload.serviceFeeBps,
    networkFee: payload.networkFee,
    depositAddress: payload.depositAddress.trim(),
    image: payload.image.trim(),
    iconScale: payload.iconScale,
    active: payload.active ?? true
  });

  const created = findRuntimeAssetById(assetId, { includeInactive: true });
  if (!created) {
    return res.status(500).json({ message: 'Не удалось создать актив.' });
  }
  const base = getBaseAssetById(assetId);
  return res.status(201).json({
    asset: {
      ...created,
      defaultDepositAddress: base?.depositAddress ?? created.depositAddress
    }
  });
});

router.patch('/assets/:id', authenticateAdmin, (req, res) => {
  const { id } = req.params as { id: string };
  const asset = findRuntimeAssetById(id, { includeInactive: true });
  if (!asset) {
    return res.status(404).json({ message: 'Актив не найден.' });
  }
  const parsed = updateAssetSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Некорректные параметры', issues: parsed.error.issues });
  }

  const payload = parsed.data;
  const updatePayload: { depositAddress?: string | null; active?: boolean } = {};
  let shouldUpdate = false;

  if (payload.depositAddress !== undefined) {
    updatePayload.depositAddress =
      payload.depositAddress === '' || payload.depositAddress === null
        ? null
        : payload.depositAddress;
    shouldUpdate = true;
  }
  if (payload.active !== undefined) {
    updatePayload.active = payload.active;
    shouldUpdate = true;
  }

  if (shouldUpdate) {
    assetOverrideRepository.upsert(id, updatePayload);
  }

  const updated = findRuntimeAssetById(id, { includeInactive: true });
  if (!updated) {
    return res.status(404).json({ message: 'Актив не найден.' });
  }
  const base = getBaseAssetById(updated.id);
  return res.json({
    asset: {
      ...updated,
      defaultDepositAddress: base?.depositAddress ?? updated.depositAddress
    }
  });
});

const updateRequestStatusSchema = z.object({
  status: z.enum(REQUEST_STATUS_VALUES)
});

router.patch('/requests/:id/status', authenticateAdmin, (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const { id } = req.params as { id: string };
  const parsed = updateRequestStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Некорректный статус', issues: parsed.error.issues });
  }

  const updated = exchangeRequestRepository.updateStatus(id, parsed.data.status);
  if (!updated) {
    return res.status(404).json({ message: 'Заявка не найдена.' });
  }

  if (updated.userId) {
    activityRepository.add({
      userId: updated.userId,
      kind: 'request',
      action: 'exchange_request_status_updated',
      metadata: {
        requestId: updated.id,
        status: updated.status,
        updatedBy: authReq.user.id
      },
      ipAddress: req.ip ?? null,
      userAgent: req.get('user-agent') ?? null
    });
  }

  const user = updated.userId ? userRepository.findById(updated.userId) : null;

  void notifySupport.requestStatusChanged({
    requestId: updated.id,
    status: updated.status,
    updatedBy: authReq.user.email
  });

  return res.json({
    request: updated,
    user: user ? toPublicUser(user) : null
  });
});

const usersQuerySchema = z.object({
  query: z.string().optional()
});

router.get('/users', authenticateAdmin, (req, res) => {
  const parsed = usersQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Некорректные параметры запроса', issues: parsed.error.issues });
  }

  const list = parsed.data.query
    ? userRepository.search(parsed.data.query)
    : userRepository.list();

  return res.json({ users: list.map(toPublicUser) });
});

const USER_SUMMARY_ACTIVITY_LIMIT = 100;
const USER_SUMMARY_REQUEST_LIMIT = 20;
const USER_SUMMARY_SESSION_LIMIT = 5;

router.get('/users/:id/summary', authenticateAdmin, async (req, res) => {
  const { id } = req.params as { id: string };
  const user = userRepository.findById(id);
  if (!user) {
    return res.status(404).json({ message: 'Пользователь не найден.' });
  }

  const verification = verificationRepository.getByUserId(id);
  const documentsRaw = documentRepository.listByUserId(id);
  const documents = await Promise.all(
    documentsRaw.map(async document => ({
      ...document,
      url: await getObjectUrl(document.storageKey)
    }))
  );

  const activity = activityRepository.listByUserId(id, {
    limit: USER_SUMMARY_ACTIVITY_LIMIT
  });

  const requests = exchangeRequestRepository.listByUserId(id).slice(0, USER_SUMMARY_REQUEST_LIMIT);

  const sessionsRaw = refreshTokenRepository
    .listActiveByUserId(id)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, USER_SUMMARY_SESSION_LIMIT)
    .map(session => ({
      id: session.id,
      createdAt: session.createdAt,
      expiresAt: session.expiresAt,
      ipAddress: session.ipAddress ?? null,
      userAgent: session.userAgent ?? null,
      current: false
    }));

  const stats = requests.reduce(
    (acc, request) => {
      acc.totalRequests += 1;
      switch (request.status) {
        case 'pending':
          acc.pendingRequests += 1;
          break;
        case 'completed':
          acc.completedRequests += 1;
          break;
        case 'failed':
          acc.failedRequests += 1;
          break;
        case 'cancelled':
          acc.cancelledRequests += 1;
          break;
        default:
          break;
      }
      return acc;
    },
    {
      totalRequests: 0,
      pendingRequests: 0,
      completedRequests: 0,
      cancelledRequests: 0,
      failedRequests: 0
    }
  );

  const lastActivityAt = activity.items[0]?.createdAt ?? null;
  const lastLoginAt = activity.items.find(item => item.kind === 'auth' && item.action === 'login_success')?.createdAt ?? null;

  return res.json({
    user: toPublicUser(user),
    kyc: {
      status: verification.status,
      updatedAt: verification.updatedAt,
      note: verification.note ?? null
    },
    documents,
    sessions: sessionsRaw,
    stats: {
      ...stats,
      lastActivityAt,
      lastLoginAt
    },
    recentRequests: requests,
    recentActivity: activity.items
  });
});

router.post('/users/:id/ban', authenticateAdmin, (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const { id } = req.params as { id: string };
  const parsed = banUserSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Некорректные параметры', issues: parsed.error.issues });
  }
  if (authReq.user.id === id) {
    return res.status(400).json({ message: 'Нельзя заблокировать собственный аккаунт.' });
  }
  const user = userRepository.findById(id);
  if (!user) {
    return res.status(404).json({ message: 'Пользователь не найден.' });
  }
  if (user.role === 'admin') {
    return res.status(400).json({ message: 'Нельзя блокировать администратора.' });
  }
  if (user.status === 'banned') {
    return res.json({ user: toPublicUser(user) });
  }

  const updated = userRepository.setStatus(user.id, 'banned');
  if (!updated) {
    return res.status(500).json({ message: 'Не удалось обновить пользователя.' });
  }

  refreshTokenRepository.revokeByUserId(user.id);

  activityRepository.add({
    userId: user.id,
    kind: 'security',
    action: 'account_banned',
    metadata: {
      reason: parsed.data.reason ?? null,
      adminId: authReq.user.id
    },
    ipAddress: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null
  });

  return res.json({ user: toPublicUser(updated) });
});

router.post('/users/:id/unban', authenticateAdmin, (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const { id } = req.params as { id: string };
  if (authReq.user.id === id) {
    return res.status(400).json({ message: 'Нельзя разблокировать собственный аккаунт.' });
  }
  const user = userRepository.findById(id);
  if (!user) {
    return res.status(404).json({ message: 'Пользователь не найден.' });
  }
  if (user.status !== 'banned') {
    return res.json({ user: toPublicUser(user) });
  }

  const updated = userRepository.setStatus(user.id, 'active');
  if (!updated) {
    return res.status(500).json({ message: 'Не удалось обновить пользователя.' });
  }

  activityRepository.add({
    userId: user.id,
    kind: 'security',
    action: 'account_unbanned',
    metadata: {
      adminId: authReq.user.id
    },
    ipAddress: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null
  });

  return res.json({ user: toPublicUser(updated) });
});

router.delete('/users/:id', authenticateAdmin, async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const { id } = req.params as { id: string };
  if (authReq.user.id === id) {
    return res.status(400).json({ message: 'Нельзя удалить собственный аккаунт.' });
  }
  const user = userRepository.findById(id);
  if (!user) {
    return res.status(404).json({ message: 'Пользователь не найден.' });
  }
  if (user.role === 'admin' && userRepository.countByRole('admin') <= 1) {
    return res.status(400).json({ message: 'Нельзя удалить последнего администратора.' });
  }

  const documents = documentRepository.listByUserId(id);
  const avatarKey = user.avatarUrl ?? null;

  refreshTokenRepository.revokeByUserId(id);
  deleteUserCascade(id);

  await deleteStorageObject(avatarKey);
  await Promise.all(documents.map(doc => deleteStorageObject(doc.storageKey)));

  return res.status(204).send();
});

const supportThreadQuerySchema = z.object({
  status: z.enum(['open', 'closed']).optional(),
  search: z.string().optional(),
  folderId: z.string().optional()
});

const supportFolderSchema = z.object({
  name: z.string().trim().min(1).max(120)
});

const supportFolderAssignSchema = z.object({
  folderId: z.string().trim().optional().nullable()
});

const supportThreadMuteSchema = z.object({
  muted: z.boolean()
});

const supportThreadNoteSchema = z.object({
  note: z.string().trim().max(2000).optional().nullable()
});

router.get('/support/folders', authenticateAdmin, (_req, res) => {
  const folders = supportFolderRepository.list();
  res.json({ folders });
});

router.post('/support/folders', authenticateAdmin, (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const parsed = supportFolderSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Некорректное название папки', issues: parsed.error.issues });
  }
  const folder = supportFolderRepository.create(parsed.data.name, authReq.user.id);
  res.status(201).json({ folder });
});

router.patch('/support/folders/:id', authenticateAdmin, (req, res) => {
  const { id } = req.params as { id: string };
  const parsed = supportFolderSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Некорректное название папки', issues: parsed.error.issues });
  }
  const updated = supportFolderRepository.rename(id, parsed.data.name);
  if (!updated) {
    return res.status(404).json({ message: 'Папка не найдена.' });
  }
  res.json({ folder: updated });
});

router.delete('/support/folders/:id', authenticateAdmin, (req, res) => {
  const { id } = req.params as { id: string };
  const deleted = supportFolderRepository.delete(id);
  if (!deleted) {
    return res.status(404).json({ message: 'Папка не найдена.' });
  }
  res.status(204).send();
});

router.get('/support/threads', authenticateAdmin, (req, res) => {
  const parsed = supportThreadQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Некорректные параметры запроса', issues: parsed.error.issues });
  }
  const searchNeedle = parsed.data.search?.trim().toLowerCase() ?? '';
  const folderFilter = parsed.data.folderId ?? null;
  const threadsRaw = supportThreadRepository.listAll().filter(thread => {
    if (parsed.data.status && thread.status !== parsed.data.status) {
      return false;
    }
    if (folderFilter !== null && folderFilter !== undefined) {
      if (folderFilter === '') {
        if (thread.folderId) return false;
      } else if (thread.folderId !== folderFilter) {
        return false;
      }
    }
    if (!searchNeedle) {
      return true;
    }
    const contactHaystack = [thread.contactEmail ?? '', thread.contactName ?? '', thread.contactTelegram ?? '']
      .join(' ')
      .toLowerCase();
    if (contactHaystack.includes(searchNeedle)) {
      return true;
    }
    if (thread.userId) {
      const user = userRepository.findById(thread.userId);
      if (user) {
        const userHaystack = [user.email, user.name ?? ''].join(' ').toLowerCase();
        if (userHaystack.includes(searchNeedle)) {
          return true;
        }
      }
    }
    return false;
  });
  const threads = threadsRaw.map(thread => {
    const user = thread.userId ? userRepository.findById(thread.userId) : null;
    return {
      thread,
      user: user ? toPublicUser(user) : null
    };
  });
  res.json({ threads });
});

const adminSupportMessageSchema = z.object({
  text: z.string().trim().min(1, 'Сообщение не может быть пустым.').max(2000, 'Сообщение слишком длинное.')
});

router.get('/support/threads/:id/messages', authenticateAdmin, (req, res) => {
  const { id } = req.params as { id: string };
  const thread = supportThreadRepository.findById(id);
  if (!thread) {
    return res.status(404).json({ message: 'Чат не найден.' });
  }
  const since = typeof req.query.since === 'string' ? req.query.since : undefined;
  const messages = supportMessageRepository.listByThreadId(thread.id, { since: since ?? null });
  res.json({ messages });
});

router.post('/support/threads/:id/messages', authenticateAdmin, (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const { id } = req.params as { id: string };
  const thread = supportThreadRepository.findById(id);
  if (!thread) {
    return res.status(404).json({ message: 'Чат не найден.' });
  }
  const parsed = adminSupportMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Некорректное сообщение', issues: parsed.error.issues });
  }
  supportThreadRepository.markRead(thread.id, 'admin');
  const message = supportMessageRepository.create({
    threadId: thread.id,
    sender: 'admin',
    authorId: authReq.user.id,
    text: parsed.data.text,
    notify: 'user'
  });
  res.status(201).json({ message });
});

router.patch('/support/threads/:id/folder', authenticateAdmin, (req, res) => {
  const { id } = req.params as { id: string };
  const parsed = supportFolderAssignSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Некорректные параметры', issues: parsed.error.issues });
  }
  const thread = supportThreadRepository.findById(id);
  if (!thread) {
    return res.status(404).json({ message: 'Чат не найден.' });
  }
  const targetId = parsed.data.folderId ?? null;
  if (targetId) {
    const folder = supportFolderRepository.findById(targetId);
    if (!folder) {
      return res.status(404).json({ message: 'Папка не найдена.' });
    }
  }
  const updated = supportThreadRepository.setFolder(thread.id, targetId);
  res.json({ thread: updated ?? thread });
});

router.patch('/support/threads/:id/mute', authenticateAdmin, (req, res) => {
  const { id } = req.params as { id: string };
  const parsed = supportThreadMuteSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Некорректные параметры', issues: parsed.error.issues });
  }
  const thread = supportThreadRepository.findById(id);
  if (!thread) {
    return res.status(404).json({ message: 'Чат не найден.' });
  }
  const updated = supportThreadRepository.setMuted(thread.id, parsed.data.muted);
  res.json({ thread: updated ?? thread });
});

router.patch('/support/threads/:id/note', authenticateAdmin, (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const { id } = req.params as { id: string };
  const parsed = supportThreadNoteSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Некорректные параметры', issues: parsed.error.issues });
  }
  const thread = supportThreadRepository.findById(id);
  if (!thread) {
    return res.status(404).json({ message: 'Чат не найден.' });
  }
  const updated = supportThreadRepository.setAdminNote(thread.id, parsed.data.note ?? null, authReq.user.id);
  res.json({ thread: updated ?? thread });
});

const adminSupportMessageUpdateSchema = z.object({
  text: z.string().trim().min(1).max(2000)
});

router.patch('/support/threads/:threadId/messages/:messageId', authenticateAdmin, (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const { threadId, messageId } = req.params as { threadId: string; messageId: string };
  const thread = supportThreadRepository.findById(threadId);
  if (!thread) {
    return res.status(404).json({ message: 'Чат не найден.' });
  }
  const parsed = adminSupportMessageUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Некорректное сообщение', issues: parsed.error.issues });
  }
  const message = supportMessageRepository.findById(messageId);
  if (!message || message.threadId !== thread.id) {
    return res.status(404).json({ message: 'Сообщение не найдено.' });
  }
  if (message.sender !== 'user' && message.sender !== 'admin') {
    return res.status(400).json({ message: 'Эти сообщения нельзя редактировать.' });
  }
  const updated = supportMessageRepository.updateText(message.id, parsed.data.text, authReq.user.id);
  if (!updated) {
    return res.status(500).json({ message: 'Не удалось обновить сообщение.' });
  }
  res.json({ message: updated });
});

const sendSystemMessage = (
  thread: NonNullable<ReturnType<typeof supportThreadRepository.findById>>,
  kind: 'agent_joined' | 'closed' | 'rating_request',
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

router.post('/support/threads/:id/join', authenticateAdmin, (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const { id } = req.params as { id: string };
  const thread = supportThreadRepository.findById(id);
  if (!thread) {
    return res.status(404).json({ message: 'Чат не найден.' });
  }
  const updated = supportThreadRepository.setJoined(thread.id, authReq.user.id) ?? thread;
  if (
    !supportMessageRepository.hasMessageOfKind(updated.id, 'agent_joined') &&
    supportMessageRepository.hasMessageOfKind(updated.id, 'queued') &&
    supportMessageRepository.countBySender(updated.id, 'user') > 0
  ) {
    supportMessageRepository.create({
      threadId: updated.id,
      sender: 'admin',
      authorId: authReq.user.id,
      text: `Здравствуйте! Я ${updated.agentAlias} из службы поддержки AstrumBit`,
      kind: 'agent_joined',
      notify: 'user'
    });
  }
  supportThreadRepository.markRead(updated.id, 'admin');
  return res.json({ thread: updated });
});

router.patch('/support/threads/:id/close', authenticateAdmin, (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const { id } = req.params as { id: string };
  const thread = supportThreadRepository.findById(id);
  if (!thread) {
    return res.status(404).json({ message: 'Чат не найден.' });
  }
  const updated = supportThreadRepository.close(thread.id, authReq.user.id) ?? thread;
  if (!supportMessageRepository.hasMessageOfKind(updated.id, 'closed')) {
    sendSystemMessage(
      updated,
      'closed',
      'Диалог закрыт. Если появятся новые вопросы — откройте чат снова.'
    );
  }
  if (!supportMessageRepository.hasMessageOfKind(updated.id, 'rating_request')) {
    sendSystemMessage(
      updated,
      'rating_request',
      `Оцените работу оператора ${updated.agentAlias}. Нам важно ваше мнение!`
    );
  }
  res.json({ thread: updated });
});

router.patch('/support/threads/:id/read', authenticateAdmin, (req, res) => {
  const { id } = req.params as { id: string };
  const thread = supportThreadRepository.findById(id);
  if (!thread) {
    return res.status(404).json({ message: 'Чат не найден.' });
  }
  const updated = supportThreadRepository.markRead(thread.id, 'admin');
  res.json({ thread: updated ?? thread });
});

router.delete('/support/threads/:id', authenticateAdmin, (req, res) => {
  const { id } = req.params as { id: string };
  const thread = supportThreadRepository.findById(id);
  if (!thread) {
    return res.status(404).json({ message: 'Чат не найден.' });
  }
  if (thread.status !== 'closed') {
    return res.status(400).json({ message: 'Удалять можно только закрытые чаты.' });
  }
  supportMessageRepository.deleteByThreadId(thread.id);
  supportThreadRepository.delete(thread.id);
  res.status(204).send();
});

export const adminRouter = router;
