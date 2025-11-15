import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { nanoid } from 'nanoid';
import { env } from './env';
import { resolveAvatarUrl } from './storage';
import type {
  ExchangeRequestRecord,
  NewExchangeRequest,
  RefreshTokenRecord,
  UserRecord,
  PublicUser,
  ActivityRecord,
  DocumentRecord,
  VerificationRecord,
  UserPreferences,
  SupportThreadRecord,
  SupportMessageRecord,
  SupportThreadStatus,
  SupportMessageKind,
  AssetOverrideRecord,
  UserStatus,
  CustomAssetRecord,
  SupportFolderRecord,
} from './types';
import { pickNextAgentAlias } from './config/support';

interface DatabaseSchema {
  users: UserRecord[];
  refreshTokens: RefreshTokenRecord[];
  exchangeRequests: ExchangeRequestRecord[];
  activities: ActivityRecord[];
  documents: DocumentRecord[];
  verifications: VerificationRecord[];
  supportThreads: SupportThreadRecord[];
  supportMessages: SupportMessageRecord[];
  assetOverrides: AssetOverrideRecord[];
  customAssets: CustomAssetRecord[];
  supportFolders: SupportFolderRecord[];
}

const defaultPreferences = (): UserPreferences => ({
  productUpdates: false,
  securityAlerts: true,
});

const ensureDirectory = (filePath: string) => {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
};

const sanitizeDatabase = (data: unknown): DatabaseSchema => {
  if (!data || typeof data !== 'object') {
    return {
      users: [],
      refreshTokens: [],
      exchangeRequests: [],
      activities: [],
      documents: [],
      verifications: [],
      supportThreads: [],
      supportMessages: [],
      assetOverrides: [],
      customAssets: [],
      supportFolders: []
    };
  }
  const record = data as Partial<DatabaseSchema>;
  const normalizeUser = (user: Partial<UserRecord>): UserRecord => {
    const preferences = user.preferences
      ? {
          ...defaultPreferences(),
          ...user.preferences,
        }
      : defaultPreferences();
    const role = (user.role as UserRecord['role']) ?? 'user';
    const status = (user.status as UserStatus) ?? 'active';
    return {
      id: user.id ?? nanoid(),
      email: user.email ?? '',
      passwordHash: user.passwordHash ?? '',
      name: user.name ?? null,
      phone: user.phone ?? null,
      company: user.company ?? null,
      avatarUrl: user.avatarUrl ?? null,
      preferences,
      role,
      status,
      bannedAt: status === 'banned' ? (user.bannedAt ?? new Date().toISOString()) : user.bannedAt ?? null,
      deletedAt: user.deletedAt ?? null,
      createdAt: user.createdAt ?? new Date().toISOString(),
      updatedAt: user.updatedAt ?? new Date().toISOString()
    };
  };
  const normalizeExchangeRequest = (request: Partial<ExchangeRequestRecord>): ExchangeRequestRecord => ({
    id: request.id ?? nanoid(),
    createdAt: request.createdAt ?? new Date().toISOString(),
    status: request.status ?? 'pending',
    userId: request.userId ?? null,
    from_token: request.from_token ?? '',
    from_network: request.from_network ?? null,
    from_amount: Number(request.from_amount ?? 0),
    to_token: request.to_token ?? '',
    to_network: request.to_network ?? null,
    to_amount: Number(request.to_amount ?? 0),
    full_name: request.full_name ?? '',
    email: request.email ?? '',
    phone: request.phone ?? '',
    telegram: request.telegram ?? null,
    wallet_address: request.wallet_address ?? '',
    comments: request.comments ?? null,
    payment_address: request.payment_address ?? '',
    rate: typeof request.rate === 'number' ? request.rate : null,
    service_fee: typeof request.service_fee === 'number' ? request.service_fee : null,
    network_fee: typeof request.network_fee === 'number' ? request.network_fee : null,
    quote_expires_at: request.quote_expires_at ?? null,
  });
  const normalizeActivity = (activity: Partial<ActivityRecord>): ActivityRecord => ({
    id: activity.id ?? nanoid(),
    userId: activity.userId ?? '',
    kind: activity.kind ?? 'auth',
    action: activity.action ?? '',
    metadata: activity.metadata ?? null,
    createdAt: activity.createdAt ?? new Date().toISOString(),
    ipAddress: activity.ipAddress ?? null,
    userAgent: activity.userAgent ?? null,
  });
  const normalizeDocument = (document: Partial<DocumentRecord> & { filename?: string }): DocumentRecord => ({
    id: document.id ?? nanoid(),
    userId: document.userId ?? '',
    storageKey: document.storageKey ?? document.filename ?? '',
    originalName: document.originalName ?? '',
    mimeType: document.mimeType ?? 'application/octet-stream',
    size: Number(document.size ?? 0),
    uploadedAt: document.uploadedAt ?? new Date().toISOString(),
  });
  const normalizeVerification = (item: Partial<VerificationRecord>): VerificationRecord => ({
    userId: item.userId ?? '',
    status: item.status ?? 'not_started',
    updatedAt: item.updatedAt ?? new Date().toISOString(),
    note: item.note ?? null,
  });
  const normalizeSupportThread = (thread: Partial<SupportThreadRecord>): SupportThreadRecord => ({
    id: thread.id ?? nanoid(),
    userId: thread.userId ?? null,
    status: (thread.status as SupportThreadStatus) ?? 'open',
    createdAt: thread.createdAt ?? new Date().toISOString(),
    updatedAt: thread.updatedAt ?? new Date().toISOString(),
    lastMessageAt: thread.lastMessageAt ?? new Date().toISOString(),
    agentAlias: thread.agentAlias ?? pickNextAgentAlias(0),
    contactName: thread.contactName ?? null,
    contactEmail: thread.contactEmail ?? null,
    contactTelegram: thread.contactTelegram ?? null,
    unreadForAdmin: Number.isFinite(thread.unreadForAdmin) ? Number(thread.unreadForAdmin) : 0,
    unreadForUser: Number.isFinite(thread.unreadForUser) ? Number(thread.unreadForUser) : 0,
    joinedByAdminId: thread.joinedByAdminId ?? null,
    joinedAt: thread.joinedAt ?? null,
    closedByAdminId: thread.closedByAdminId ?? null,
    closedAt: thread.closedAt ?? null,
    ratingScore: Number.isFinite(thread.ratingScore) ? Number(thread.ratingScore) : null,
    ratingComment: thread.ratingComment ?? null,
    ratedAt: thread.ratedAt ?? null,
    inactivityStage: (thread.inactivityStage as 0 | 1 | 2 | undefined) ?? 0
  });
  const normalizeSupportMessage = (message: Partial<SupportMessageRecord>): SupportMessageRecord => ({
    id: message.id ?? nanoid(),
    threadId: message.threadId ?? '',
    sender: message.sender === 'admin' ? 'admin' : message.sender === 'system' ? 'system' : 'user',
    authorId: message.authorId ?? null,
    text: message.text ?? '',
    createdAt: message.createdAt ?? new Date().toISOString(),
    readAt: message.readAt ?? null,
    kind: (message.kind as SupportMessageKind) ?? null,
    editedAt: message.editedAt ?? null,
    editedByAdminId: message.editedByAdminId ?? null
  });
  const normalizeAssetOverride = (item: Partial<AssetOverrideRecord>): AssetOverrideRecord => ({
    assetId: item.assetId ?? '',
    depositAddress: typeof item.depositAddress === 'string' ? item.depositAddress : null,
    active: typeof item.active === 'boolean' ? item.active : undefined,
    updatedAt: item.updatedAt ?? new Date().toISOString()
  });
  const normalizeCustomAsset = (item: Partial<CustomAssetRecord>): CustomAssetRecord => ({
    id: item.id ?? nanoid(),
    symbol: (item.symbol ?? '').toUpperCase(),
    name: item.name ?? '',
    network: item.network ?? '',
    networkLabel: item.networkLabel ?? '',
    decimals: Number.isFinite(item.decimals) ? Number(item.decimals) : 0,
    coingeckoId: item.coingeckoId ?? '',
    minAmount: Number.isFinite(item.minAmount) ? Number(item.minAmount) : 0,
    serviceFeeBps: Number.isFinite(item.serviceFeeBps) ? Number(item.serviceFeeBps) : 0,
    networkFee: Number.isFinite(item.networkFee) ? Number(item.networkFee) : 0,
    depositAddress: item.depositAddress ?? '',
    image: item.image ?? '',
    iconScale: typeof item.iconScale === 'number' ? item.iconScale : null,
    active: typeof item.active === 'boolean' ? item.active : true,
    createdAt: item.createdAt ?? new Date().toISOString(),
    updatedAt: item.updatedAt ?? new Date().toISOString()
  });
  const normalizeSupportFolder = (item: Partial<SupportFolderRecord>): SupportFolderRecord => ({
    id: item.id ?? nanoid(),
    name: item.name ?? 'Новая папка',
    createdByAdminId: item.createdByAdminId ?? 'system',
    createdAt: item.createdAt ?? new Date().toISOString(),
    updatedAt: item.updatedAt ?? new Date().toISOString()
  });
  return {
    users: Array.isArray(record.users)
      ? (record.users as UserRecord[]).map(user => normalizeUser(user))
      : [],
    refreshTokens: Array.isArray(record.refreshTokens)
      ? (record.refreshTokens as RefreshTokenRecord[])
      : [],
    exchangeRequests: Array.isArray(record.exchangeRequests)
      ? (record.exchangeRequests as ExchangeRequestRecord[]).map(request => normalizeExchangeRequest(request))
      : [],
    activities: Array.isArray(record.activities)
      ? (record.activities as ActivityRecord[]).map(activity => normalizeActivity(activity))
      : [],
    documents: Array.isArray(record.documents)
      ? (record.documents as DocumentRecord[]).map(document => normalizeDocument(document))
      : [],
    verifications: Array.isArray(record.verifications)
      ? (record.verifications as VerificationRecord[]).map(item => normalizeVerification(item))
      : [],
    supportThreads: Array.isArray(record.supportThreads)
      ? (record.supportThreads as SupportThreadRecord[]).map(thread => normalizeSupportThread(thread))
      : [],
    supportMessages: Array.isArray(record.supportMessages)
      ? (record.supportMessages as SupportMessageRecord[]).map(message => normalizeSupportMessage(message))
      : [],
    assetOverrides: Array.isArray(record.assetOverrides)
      ? (record.assetOverrides as AssetOverrideRecord[]).map(item => normalizeAssetOverride(item)).filter(item => item.assetId)
      : [],
    customAssets: Array.isArray((record as any).customAssets)
      ? ((record as any).customAssets as CustomAssetRecord[]).map(item => normalizeCustomAsset(item)).filter(item => item.id)
      : [],
    supportFolders: Array.isArray((record as any).supportFolders)
      ? ((record as any).supportFolders as SupportFolderRecord[]).map(item => normalizeSupportFolder(item)).filter(item => item.id)
      : [],
  };
};

ensureDirectory(env.DATABASE_PATH);

const loadDatabase = (): DatabaseSchema => {
  if (!fs.existsSync(env.DATABASE_PATH)) {
    return {
      users: [],
      refreshTokens: [],
      exchangeRequests: [],
      activities: [],
      documents: [],
      verifications: [],
      supportThreads: [],
      supportMessages: [],
      assetOverrides: [],
      customAssets: [],
      supportFolders: []
    };
  }

  try {
    const raw = fs.readFileSync(env.DATABASE_PATH, 'utf-8');
    return sanitizeDatabase(JSON.parse(raw));
  } catch (error) {
    console.warn('[db] Failed to load database, creating a new one', error);
    return {
      users: [],
      refreshTokens: [],
      exchangeRequests: [],
      activities: [],
      documents: [],
      verifications: [],
      supportThreads: [],
      supportMessages: [],
      assetOverrides: [],
      customAssets: [],
      supportFolders: []
    };
  }
};

let database: DatabaseSchema = loadDatabase();

database.supportThreads.forEach((thread, index) => {
  if (!thread.agentAlias) {
    thread.agentAlias = pickNextAgentAlias(index);
  }
  thread.joinedByAdminId = thread.joinedByAdminId ?? null;
  thread.joinedAt = thread.joinedAt ?? null;
  thread.closedByAdminId = thread.closedByAdminId ?? null;
  thread.closedAt = thread.closedAt ?? null;
  thread.ratingScore = thread.ratingScore ?? null;
  thread.ratingComment = thread.ratingComment ?? null;
  thread.ratedAt = thread.ratedAt ?? null;
  thread.folderId = thread.folderId ?? null;
  thread.adminMuted = typeof thread.adminMuted === 'boolean' ? thread.adminMuted : false;
  thread.adminNote = thread.adminNote ?? null;
  thread.adminNoteAuthorId = thread.adminNoteAuthorId ?? null;
  thread.adminNoteUpdatedAt = thread.adminNoteUpdatedAt ?? null;
});

const resolveAgentAlias = (userId: string | null): string => {
  if (userId) {
    const count = database.supportThreads.filter(thread => thread.userId === userId).length;
    return pickNextAgentAlias(count);
  }
  const guestCount = database.supportThreads.filter(thread => thread.userId === null).length;
  return pickNextAgentAlias(guestCount);
};

const persist = () => {
  fs.writeFileSync(env.DATABASE_PATH, JSON.stringify(database, null, 2), 'utf-8');
};

const sha256 = (input: string) => crypto.createHash('sha256').update(input).digest('hex');

export const userRepository = {
  create: (data: { email: string; passwordHash: string; name?: string | null; role?: 'user' | 'admin' }): UserRecord => {
    const now = new Date().toISOString();
    const user: UserRecord = {
      id: nanoid(),
      email: data.email.toLowerCase(),
      passwordHash: data.passwordHash,
      name: data.name ?? null,
      phone: null,
      company: null,
      avatarUrl: null,
      preferences: defaultPreferences(),
      role: data.role ?? 'user',
      status: 'active',
      bannedAt: null,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    database.users.push(user);
    persist();
    return user;
  },
  findByEmail: (email: string): UserRecord | undefined =>
    database.users.find((user) => user.email === email.toLowerCase() && !user.deletedAt),
  findById: (id: string): UserRecord | undefined =>
    database.users.find((user) => user.id === id && !user.deletedAt),
  updateProfile: (
    id: string,
    profile: { name?: string | null; phone?: string | null; company?: string | null }
  ): UserRecord | undefined => {
    const user = database.users.find((item) => item.id === id);
    if (!user) return undefined;
    if (profile.name !== undefined) {
      user.name = profile.name ?? null;
    }
    if (profile.phone !== undefined) {
      user.phone = profile.phone ?? null;
    }
    if (profile.company !== undefined) {
      user.company = profile.company ?? null;
    }
    user.updatedAt = new Date().toISOString();
    persist();
    return user;
  },
  updatePassword: (id: string, passwordHash: string): UserRecord | undefined => {
    const user = database.users.find((item) => item.id === id);
    if (!user) return undefined;
    user.passwordHash = passwordHash;
    user.updatedAt = new Date().toISOString();
    persist();
    return user;
  },
  updatePreferences: (
    id: string,
    preferences: Partial<UserPreferences>
  ): UserRecord | undefined => {
    const user = database.users.find((item) => item.id === id);
    if (!user) return undefined;
    const next: UserPreferences = {
      ...defaultPreferences(),
      ...(user.preferences ?? {}),
      ...preferences,
    };
    user.preferences = next;
    user.updatedAt = new Date().toISOString();
    persist();
    return user;
  },
  updateAvatar: (id: string, avatarUrl: string | null): UserRecord | undefined => {
    const user = database.users.find((item) => item.id === id);
    if (!user) return undefined;
    user.avatarUrl = avatarUrl;
    user.updatedAt = new Date().toISOString();
    persist();
    return user;
  },
  list: (): UserRecord[] => {
    return [...database.users]
      .filter(user => !user.deletedAt)
      .sort((a, b) => a.email.localeCompare(b.email));
  },
  search: (query: string): UserRecord[] => {
    const needles = query.trim().toLowerCase();
    if (!needles) {
      return userRepository.list();
    }
    return database.users.filter(user => {
      if (user.deletedAt) return false;
      const haystack = [user.email, user.name ?? '', user.id].join(' ').toLowerCase();
      return haystack.includes(needles);
    });
  },
  setRole: (id: string, role: UserRecord['role']): UserRecord | undefined => {
    const user = database.users.find(item => item.id === id);
    if (!user) return undefined;
    user.role = role;
    user.updatedAt = new Date().toISOString();
    persist();
    return user;
  },
  countByRole: (role: UserRecord['role']): number => {
    return database.users.filter(user => user.role === role && !user.deletedAt).length;
  },
  setStatus: (id: string, status: UserRecord['status']): UserRecord | undefined => {
    const user = database.users.find(item => item.id === id);
    if (!user) return undefined;
    const now = new Date().toISOString();
    user.status = status;
    user.bannedAt = status === 'banned' ? now : null;
    user.updatedAt = now;
    persist();
    return user;
  },
  deleteById: (id: string): UserRecord | null => {
    const index = database.users.findIndex(user => user.id === id);
    if (index === -1) {
      return null;
    }
    const [removed] = database.users.splice(index, 1);
    persist();
    return removed ?? null;
  },
};

export const deleteUserCascade = (userId: string): UserRecord | null => {
  const removed = userRepository.deleteById(userId);
  if (!removed) {
    return null;
  }

  database.refreshTokens = database.refreshTokens.filter(token => token.userId !== userId);
  database.activities = database.activities.filter(activity => activity.userId !== userId);
  database.documents = database.documents.filter(document => document.userId !== userId);
  database.verifications = database.verifications.filter(verification => verification.userId !== userId);
  database.supportThreads = database.supportThreads.filter(thread => thread.userId !== userId);
  const remainingThreadIds = new Set(database.supportThreads.map(thread => thread.id));
  database.supportMessages = database.supportMessages.filter(message => remainingThreadIds.has(message.threadId));
  database.exchangeRequests.forEach(request => {
    if (request.userId === userId) {
      request.userId = null;
    }
  });

  persist();
  return removed;
};

export const refreshTokenRepository = {
  create: (data: {
    token: string;
    userId: string;
    expiresAt: Date;
    userAgent?: string | null;
    ipAddress?: string | null;
  }): { record: RefreshTokenRecord; plaintextToken: string } => {
    const record: RefreshTokenRecord = {
      id: nanoid(),
      tokenHash: sha256(data.token),
      userId: data.userId,
      expiresAt: data.expiresAt.toISOString(),
      createdAt: new Date().toISOString(),
      userAgent: data.userAgent ?? null,
      ipAddress: data.ipAddress ?? null,
      revokedAt: null,
    };
    database.refreshTokens.push(record);
    persist();
    return { record, plaintextToken: data.token };
  },
  findValidByToken: (token: string): RefreshTokenRecord | undefined => {
    const tokenHash = sha256(token);
    const now = Date.now();
    return database.refreshTokens.find((item) => {
      if (item.tokenHash !== tokenHash) return false;
      if (item.revokedAt && item.revokedAt !== null) return false;
      if (Date.parse(item.expiresAt) <= now) return false;
      return true;
    });
  },
  listActiveByUserId: (userId: string): RefreshTokenRecord[] => {
    const now = Date.now();
    return database.refreshTokens.filter(
      (token) =>
        token.userId === userId &&
        (!token.revokedAt || token.revokedAt === null) &&
        Date.parse(token.expiresAt) > now
    );
  },
  revokeById: (id: string) => {
    const token = database.refreshTokens.find((item) => item.id === id);
    if (!token) return;
    token.revokedAt = new Date().toISOString();
    persist();
  },
  findById: (id: string): RefreshTokenRecord | undefined =>
    database.refreshTokens.find(item => item.id === id),
  revokeAllExcept: (userId: string, tokenHashesToKeep: Set<string>) => {
    let changed = false;
    const nowIso = new Date().toISOString();
    for (const token of database.refreshTokens) {
      if (token.userId !== userId) continue;
      if (token.revokedAt && token.revokedAt !== null) continue;
      if (tokenHashesToKeep.has(token.tokenHash)) continue;
      token.revokedAt = nowIso;
      changed = true;
    }
    if (changed) persist();
  },
  revokeByUserId: (userId: string) => {
    const now = new Date().toISOString();
    let changed = false;
    for (const token of database.refreshTokens) {
      if (token.userId === userId && (!token.revokedAt || token.revokedAt === null)) {
        token.revokedAt = now;
        changed = true;
      }
    }
    if (changed) persist();
  },
  removeExpired: () => {
    const now = Date.now();
    const filtered = database.refreshTokens.filter((token) => Date.parse(token.expiresAt) > now);
    if (filtered.length !== database.refreshTokens.length) {
      database.refreshTokens = filtered;
      persist();
    }
  },
};

export const exchangeRequestRepository = {
  create: (payload: NewExchangeRequest): ExchangeRequestRecord => {
    const record: ExchangeRequestRecord = {
      id: nanoid(),
      createdAt: new Date().toISOString(),
      status: (payload.status ?? 'pending') || 'pending',
      userId: payload.userId ?? null,
      from_token: payload.from_token,
      from_network: payload.from_network ?? null,
      from_amount: Number(payload.from_amount) || 0,
      to_token: payload.to_token,
      to_network: payload.to_network ?? null,
      to_amount: Number(payload.to_amount) || 0,
      full_name: payload.full_name,
      email: payload.email,
      phone: payload.phone,
      telegram: payload.telegram ?? null,
      wallet_address: payload.wallet_address,
      comments: payload.comments ?? null,
      payment_address: payload.payment_address,
      rate: payload.rate ?? null,
      service_fee: payload.service_fee ?? null,
      network_fee: payload.network_fee ?? null,
      quote_expires_at: payload.quote_expires_at ?? null,
    };

    database.exchangeRequests.push(record);
    persist();
    return record;
  },
  listByUserId: (userId: string): ExchangeRequestRecord[] => {
    return database.exchangeRequests
      .filter(request => request.userId === userId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  },
  listAll: (status?: string | null): ExchangeRequestRecord[] => {
    return database.exchangeRequests
      .filter(request => {
        if (!status) return true;
        return request.status === status;
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  },
  findById: (id: string): ExchangeRequestRecord | undefined => {
    return database.exchangeRequests.find(request => request.id === id);
  },
  updateStatus: (id: string, status: string): ExchangeRequestRecord | undefined => {
    const request = database.exchangeRequests.find(item => item.id === id);
    if (!request) return undefined;
    request.status = status;
    persist();
    return request;
  },
};

export const toPublicUser = (user: UserRecord): PublicUser => ({
  id: user.id,
  email: user.email,
  name: user.name ?? null,
  phone: user.phone ?? null,
  company: user.company ?? null,
  avatarUrl: resolveAvatarUrl(user.avatarUrl ?? null),
  preferences: user.preferences ?? defaultPreferences(),
  role: user.role,
  status: user.status,
  bannedAt: user.bannedAt ?? null,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

export const activityRepository = {
  add: (record: Omit<ActivityRecord, 'id' | 'createdAt'> & { createdAt?: string }): ActivityRecord => {
    const activity: ActivityRecord = {
      id: nanoid(),
      createdAt: record.createdAt ?? new Date().toISOString(),
      userId: record.userId,
      kind: record.kind,
      action: record.action,
      metadata: record.metadata ?? null,
      ipAddress: record.ipAddress ?? null,
      userAgent: record.userAgent ?? null,
    };
    database.activities.push(activity);
    persist();
    return activity;
  },
  listByUserId: (userId: string, options: { limit?: number; cursor?: string } = {}) => {
    const limit = Math.min(Math.max(options.limit ?? 20, 1), 100);
    const cursorTime = options.cursor ? Date.parse(options.cursor) : NaN;
    const sorted = database.activities
      .filter(activity => activity.userId === userId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const filtered = Number.isFinite(cursorTime)
      ? sorted.filter(activity => Date.parse(activity.createdAt) < cursorTime)
      : sorted;
    const items = filtered.slice(0, limit);
    const hasMore = filtered.length > limit;
    const lastItem = hasMore && items.length > 0 ? items[items.length - 1] : null;
    const nextCursor = lastItem ? lastItem.createdAt : null;
    return {
      items,
      nextCursor,
    };
  },
};

export const documentRepository = {
  create: (record: Omit<DocumentRecord, 'id' | 'uploadedAt'> & { uploadedAt?: string }): DocumentRecord => {
    const document: DocumentRecord = {
      id: nanoid(),
      userId: record.userId,
      storageKey: record.storageKey,
      originalName: record.originalName,
      mimeType: record.mimeType,
      size: record.size,
      uploadedAt: record.uploadedAt ?? new Date().toISOString(),
    };
    database.documents.push(document);
    persist();
    return document;
  },
  delete: (userId: string, documentId: string): DocumentRecord | null => {
    const index = database.documents.findIndex(
      document => document.id === documentId && document.userId === userId
    );
    if (index === -1) {
      return null;
    }
    const [removed] = database.documents.splice(index, 1);
    persist();
    return removed ?? null;
  },
  listByUserId: (userId: string): DocumentRecord[] => {
    return database.documents
      .filter(document => document.userId === userId)
      .sort((a, b) => Date.parse(b.uploadedAt) - Date.parse(a.uploadedAt));
  },
  findById: (documentId: string): DocumentRecord | undefined => {
    return database.documents.find(document => document.id === documentId);
  },
};

export const verificationRepository = {
  getByUserId: (userId: string): VerificationRecord => {
    const existing = database.verifications.find(record => record.userId === userId);
    if (existing) {
      return existing;
    }
    const fallback: VerificationRecord = {
      userId,
      status: 'not_started',
      updatedAt: new Date().toISOString(),
      note: null,
    };
    database.verifications.push(fallback);
    persist();
    return fallback;
  },
  setStatus: (userId: string, status: VerificationRecord['status'], note?: string | null): VerificationRecord => {
    let record = database.verifications.find(item => item.userId === userId);
    if (!record) {
      record = {
        userId,
        status,
        updatedAt: new Date().toISOString(),
        note: note ?? null,
      };
      database.verifications.push(record);
    } else {
      record.status = status;
      record.updatedAt = new Date().toISOString();
      record.note = note ?? null;
    }
    persist();
    return record;
  },
  listByStatus: (status?: VerificationRecord['status'] | null): VerificationRecord[] => {
    return database.verifications
      .filter(record => {
        if (!status) return true;
        return record.status === status;
      })
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  },
};

const sortThreadsByLastMessage = (list: SupportThreadRecord[]) =>
  [...list].sort((a, b) => Date.parse(b.lastMessageAt) - Date.parse(a.lastMessageAt));

export const supportThreadRepository = {
  listAll: (): SupportThreadRecord[] => sortThreadsByLastMessage(database.supportThreads),
  listByUserId: (userId: string): SupportThreadRecord[] =>
    sortThreadsByLastMessage(database.supportThreads.filter(thread => thread.userId === userId)),
  findById: (id: string): SupportThreadRecord | undefined => database.supportThreads.find(thread => thread.id === id),
  findOpenByUserId: (userId: string): SupportThreadRecord | undefined =>
    database.supportThreads.find(thread => thread.userId === userId && thread.status === 'open'),
  create: (data: {
    userId: string | null;
    contactName?: string | null;
    contactEmail?: string | null;
    contactTelegram?: string | null;
    status?: SupportThreadStatus;
    agentAlias?: string | null;
  }): SupportThreadRecord => {
    const now = new Date().toISOString();
    const thread: SupportThreadRecord = {
      id: nanoid(),
      userId: data.userId ?? null,
      status: data.status ?? 'open',
      createdAt: now,
      updatedAt: now,
      lastMessageAt: now,
      agentAlias: data.agentAlias ?? resolveAgentAlias(data.userId ?? null),
      contactName: data.contactName ?? null,
      contactEmail: data.contactEmail ?? null,
      contactTelegram: data.contactTelegram ?? null,
      unreadForAdmin: 0,
      unreadForUser: 0,
      joinedByAdminId: null,
      joinedAt: null,
      closedByAdminId: null,
      closedAt: null,
      ratingScore: null,
      ratingComment: null,
      ratedAt: null,
      inactivityStage: 0,
      folderId: null,
      adminMuted: false,
      adminNote: null,
      adminNoteAuthorId: null,
      adminNoteUpdatedAt: null
    };
    database.supportThreads.push(thread);
    persist();
    return thread;
  },
  getOrCreateForUser: (options: {
    userId: string;
    contactName?: string | null;
    contactEmail?: string | null;
    contactTelegram?: string | null;
  }): SupportThreadRecord => {
    const existing = supportThreadRepository.findOpenByUserId(options.userId);
    if (existing) {
      let changed = false;
      if ((options.contactName ?? null) && existing.contactName !== options.contactName) {
        existing.contactName = options.contactName ?? null;
        changed = true;
      }
      if ((options.contactEmail ?? null) && existing.contactEmail !== options.contactEmail) {
        existing.contactEmail = options.contactEmail ?? null;
        changed = true;
      }
      if ((options.contactTelegram ?? null) && existing.contactTelegram !== options.contactTelegram) {
        existing.contactTelegram = options.contactTelegram ?? null;
        changed = true;
      }
      if (changed) {
        existing.updatedAt = new Date().toISOString();
        persist();
      }
      return existing;
    }
    return supportThreadRepository.create(options);
  },
  countByUserId: (userId: string): number => {
    return database.supportThreads.filter(thread => thread.userId === userId).length;
  },
  setStatus: (threadId: string, status: SupportThreadStatus): SupportThreadRecord | null => {
    const thread = supportThreadRepository.findById(threadId);
    if (!thread) return null;
    thread.status = status;
    thread.updatedAt = new Date().toISOString();
    persist();
    return thread;
  },
  markRead: (threadId: string, recipient: 'admin' | 'user'): SupportThreadRecord | null => {
    const thread = supportThreadRepository.findById(threadId);
    if (!thread) return null;
    const now = new Date().toISOString();
    database.supportMessages.forEach(message => {
      if (message.threadId !== threadId || message.readAt) {
        return;
      }
      if (recipient === 'admin' && message.sender === 'user') {
        message.readAt = now;
      }
      if (recipient === 'user' && (message.sender === 'admin' || message.sender === 'system')) {
        message.readAt = now;
      }
    });
    if (recipient === 'admin') {
      thread.unreadForAdmin = 0;
    } else {
      thread.unreadForUser = 0;
    }
    thread.updatedAt = now;
    persist();
    return thread;
  },
  touchAfterMessage: (thread: SupportThreadRecord, notify: 'admin' | 'user' | null) => {
    const now = new Date().toISOString();
    thread.lastMessageAt = now;
    thread.updatedAt = now;
    if (notify === 'admin') {
      thread.unreadForAdmin += 1;
    } else if (notify === 'user') {
      thread.unreadForUser += 1;
    }
    persist();
  },
  setJoined: (threadId: string, adminId: string): SupportThreadRecord | null => {
    const thread = supportThreadRepository.findById(threadId);
    if (!thread) return null;
    if (!thread.joinedByAdminId) {
      thread.joinedByAdminId = adminId;
      thread.joinedAt = new Date().toISOString();
      thread.updatedAt = thread.joinedAt;
      persist();
    }
    return thread;
  },
  close: (threadId: string, adminId: string): SupportThreadRecord | null => {
    const thread = supportThreadRepository.findById(threadId);
    if (!thread) return null;
    thread.status = 'closed';
    thread.closedByAdminId = adminId;
    thread.closedAt = new Date().toISOString();
    thread.updatedAt = thread.closedAt;
    persist();
    return thread;
  },
  setRating: (threadId: string, rating: { score: number; comment?: string | null }): SupportThreadRecord | null => {
    const thread = supportThreadRepository.findById(threadId);
    if (!thread) return null;
    thread.ratingScore = rating.score;
    thread.ratingComment = rating.comment ?? null;
    thread.ratedAt = new Date().toISOString();
    thread.updatedAt = thread.ratedAt;
    persist();
    return thread;
  },
  setInactivityStage: (threadId: string, stage: 0 | 1 | 2) => {
    const thread = supportThreadRepository.findById(threadId);
    if (!thread) return;
    if (thread.inactivityStage !== stage) {
      thread.inactivityStage = stage;
      persist();
    }
  },
  autoClose: (threadId: string): SupportThreadRecord | null => {
    const thread = supportThreadRepository.findById(threadId);
    if (!thread) return null;
    thread.status = 'closed';
    thread.closedAt = new Date().toISOString();
    thread.closedByAdminId = null;
    thread.updatedAt = thread.closedAt;
    persist();
    return thread;
  },
  removeClosedOlderThan: (timestampMs: number) => {
    const beforeCleanup = database.supportThreads.length;
    const keepThreads: SupportThreadRecord[] = [];
    const keepMessages: SupportMessageRecord[] = [];
    const cutoff = timestampMs;

    database.supportThreads.forEach(thread => {
      if (thread.status === 'closed' && thread.closedAt && Date.parse(thread.closedAt) < cutoff) {
        return;
      }
      keepThreads.push(thread);
    });

    const keepThreadIds = new Set(keepThreads.map(thread => thread.id));
    database.supportMessages.forEach(message => {
      if (keepThreadIds.has(message.threadId)) {
        keepMessages.push(message);
      }
    });

    if (keepThreads.length !== database.supportThreads.length) {
      database.supportThreads = keepThreads;
      database.supportMessages = keepMessages;
      persist();
      return beforeCleanup - keepThreads.length;
    }
    return 0;
  },
  delete: (threadId: string) => {
    const before = database.supportThreads.length;
    const next = database.supportThreads.filter(thread => thread.id !== threadId);
    if (next.length === database.supportThreads.length) {
      return false;
    }
    database.supportThreads = next;
    persist();
    return true;
  },
  setFolder: (threadId: string, folderId: string | null): SupportThreadRecord | null => {
    const thread = supportThreadRepository.findById(threadId);
    if (!thread) return null;
    thread.folderId = folderId ?? null;
    thread.updatedAt = new Date().toISOString();
    persist();
    return thread;
  },
  setMuted: (threadId: string, muted: boolean): SupportThreadRecord | null => {
    const thread = supportThreadRepository.findById(threadId);
    if (!thread) return null;
    thread.adminMuted = muted;
    thread.updatedAt = new Date().toISOString();
    persist();
    return thread;
  },
  setAdminNote: (threadId: string, note: string | null, adminId: string): SupportThreadRecord | null => {
    const thread = supportThreadRepository.findById(threadId);
    if (!thread) return null;
    thread.adminNote = note;
    thread.adminNoteAuthorId = note ? adminId : null;
    thread.adminNoteUpdatedAt = note ? new Date().toISOString() : null;
    thread.updatedAt = new Date().toISOString();
    persist();
    return thread;
  }
};

export const supportFolderRepository = {
  list: (): SupportFolderRecord[] => [...database.supportFolders].sort((a, b) => a.name.localeCompare(b.name, 'ru')),
  findById: (id: string): SupportFolderRecord | undefined => database.supportFolders.find(folder => folder.id === id),
  create: (name: string, adminId: string): SupportFolderRecord => {
    const now = new Date().toISOString();
    const folder: SupportFolderRecord = {
      id: nanoid(),
      name,
      createdByAdminId: adminId,
      createdAt: now,
      updatedAt: now
    };
    database.supportFolders.push(folder);
    persist();
    return folder;
  },
  rename: (id: string, name: string): SupportFolderRecord | null => {
    const folder = supportFolderRepository.findById(id);
    if (!folder) return null;
    folder.name = name;
    folder.updatedAt = new Date().toISOString();
    persist();
    return folder;
  },
  delete: (id: string) => {
    const before = database.supportFolders.length;
    database.supportFolders = database.supportFolders.filter(folder => folder.id !== id);
    if (database.supportFolders.length !== before) {
      database.supportThreads.forEach(thread => {
        if (thread.folderId === id) {
          thread.folderId = null;
          thread.updatedAt = new Date().toISOString();
        }
      });
      persist();
      return true;
    }
    return false;
  }
};

export const supportMessageRepository = {
  create: (data: {
    threadId: string;
    sender: 'user' | 'admin' | 'system';
    authorId?: string | null;
    text: string;
    kind?: SupportMessageKind | null;
    notify?: 'admin' | 'user' | null;
  }): SupportMessageRecord => {
    const thread = supportThreadRepository.findById(data.threadId);
    if (!thread) {
      throw new Error(`Thread ${data.threadId} not found`);
    }
    const now = new Date().toISOString();
    const message: SupportMessageRecord = {
      id: nanoid(),
      threadId: data.threadId,
      sender: data.sender,
      authorId: data.authorId ?? null,
      text: data.text,
      createdAt: now,
      readAt: null,
      kind: data.kind ?? null,
      editedAt: null,
      editedByAdminId: null
    };
    database.supportMessages.push(message);
    const notify = data.notify ?? (data.sender === 'user' ? 'admin' : data.sender === 'admin' ? 'user' : 'user');
    supportThreadRepository.touchAfterMessage(thread, notify);
    if (thread.status === 'open') {
      supportThreadRepository.setInactivityStage(thread.id, 0);
    }
    return message;
  },
  listByThreadId: (threadId: string, options: { since?: string | null } = {}): SupportMessageRecord[] => {
    const sinceTime = options.since ? Date.parse(options.since) : NaN;
    return database.supportMessages
      .filter(message => {
        if (message.threadId !== threadId) return false;
        if (Number.isNaN(sinceTime)) return true;
        return Date.parse(message.createdAt) > sinceTime;
      })
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  },
  hasMessageOfKind: (threadId: string, kind: SupportMessageKind): boolean => {
    return database.supportMessages.some(message => message.threadId === threadId && message.kind === kind);
  },
  countBySender: (threadId: string, sender: 'user' | 'admin' | 'system'): number => {
    return database.supportMessages.filter(message => message.threadId === threadId && message.sender === sender).length;
  },
  findById: (id: string): SupportMessageRecord | undefined =>
    database.supportMessages.find(message => message.id === id),
  updateText: (messageId: string, text: string, adminId: string): SupportMessageRecord | null => {
    const message = supportMessageRepository.findById(messageId);
    if (!message) return null;
    message.text = text;
    message.editedAt = new Date().toISOString();
    message.editedByAdminId = adminId;
    persist();
    return message;
  },
  deleteByThreadId: (threadId: string) => {
    const next = database.supportMessages.filter(message => message.threadId !== threadId);
    if (next.length !== database.supportMessages.length) {
      database.supportMessages = next;
      persist();
    }
  }
};

export const computeRefreshTokenHash = (token: string) => sha256(token);

export const assetOverrideRepository = {
  list: (): AssetOverrideRecord[] => [...database.assetOverrides],
  findByAssetId: (assetId: string): AssetOverrideRecord | undefined =>
    database.assetOverrides.find(item => item.assetId === assetId),
  upsert: (
    assetId: string,
    data: { depositAddress?: string | null; active?: boolean }
  ): AssetOverrideRecord => {
    let record = assetOverrideRepository.findByAssetId(assetId);
    const now = new Date().toISOString();
    if (!record) {
      record = {
        assetId,
        depositAddress: data.depositAddress ?? null,
        active: data.active,
        updatedAt: now
      };
      database.assetOverrides.push(record);
    } else {
      if (data.depositAddress !== undefined) {
        record.depositAddress = data.depositAddress ?? null;
      }
      if (typeof data.active === 'boolean') {
        record.active = data.active;
      }
      record.updatedAt = now;
    }
    persist();
    return record;
  },
  delete: (assetId: string) => {
    const next = database.assetOverrides.filter(item => item.assetId !== assetId);
    if (next.length !== database.assetOverrides.length) {
      database.assetOverrides = next;
      persist();
    }
  }
};

export const customAssetRepository = {
  list: (): CustomAssetRecord[] => [...database.customAssets],
  findById: (assetId: string): CustomAssetRecord | undefined =>
    database.customAssets.find(item => item.id === assetId),
  create: (data: Omit<CustomAssetRecord, 'createdAt' | 'updatedAt'>): CustomAssetRecord => {
    const now = new Date().toISOString();
    const record: CustomAssetRecord = {
      ...data,
      createdAt: now,
      updatedAt: now
    };
    database.customAssets.push(record);
    persist();
    return record;
  },
  update: (assetId: string, patch: Partial<CustomAssetRecord>): CustomAssetRecord | undefined => {
    const record = customAssetRepository.findById(assetId);
    if (!record) return undefined;
    if (patch.symbol !== undefined) {
      record.symbol = patch.symbol;
    }
    if (patch.name !== undefined) {
      record.name = patch.name;
    }
    if (patch.network !== undefined) {
      record.network = patch.network;
    }
    if (patch.networkLabel !== undefined) {
      record.networkLabel = patch.networkLabel;
    }
    if (patch.decimals !== undefined) {
      record.decimals = Number(patch.decimals);
    }
    if (patch.coingeckoId !== undefined) {
      record.coingeckoId = patch.coingeckoId;
    }
    if (patch.minAmount !== undefined) {
      record.minAmount = Number(patch.minAmount);
    }
    if (patch.serviceFeeBps !== undefined) {
      record.serviceFeeBps = Number(patch.serviceFeeBps);
    }
    if (patch.networkFee !== undefined) {
      record.networkFee = Number(patch.networkFee);
    }
    if (patch.depositAddress !== undefined) {
      record.depositAddress = patch.depositAddress;
    }
    if (patch.image !== undefined) {
      record.image = patch.image;
    }
    if (patch.iconScale !== undefined) {
      record.iconScale = typeof patch.iconScale === 'number' ? patch.iconScale : null;
    }
    if (patch.active !== undefined) {
      record.active = patch.active;
    }
    record.updatedAt = new Date().toISOString();
    persist();
    return record;
  }
};
