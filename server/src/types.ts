export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  name?: string | null;
  phone?: string | null;
  company?: string | null;
  avatarUrl?: string | null;
  preferences?: UserPreferences;
  role: UserRole;
  status: UserStatus;
  bannedAt?: string | null;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type UserRole = 'user' | 'admin';
export type UserStatus = 'active' | 'banned';

export interface RefreshTokenRecord {
  id: string;
  tokenHash: string;
  userId: string;
  expiresAt: string;
  createdAt: string;
  revokedAt?: string | null;
  userAgent?: string | null;
  ipAddress?: string | null;
}

export interface PublicUser {
  id: string;
  email: string;
  name?: string | null;
  phone?: string | null;
  company?: string | null;
  avatarUrl?: string | null;
  preferences?: UserPreferences;
  role: UserRole;
  status: UserStatus;
  bannedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AssetOverrideRecord {
  assetId: string;
  depositAddress?: string | null;
  active?: boolean;
  updatedAt: string;
}

export interface CustomAssetRecord {
  id: string;
  symbol: string;
  name: string;
  network: string;
  networkLabel: string;
  decimals: number;
  coingeckoId: string;
  minAmount: number;
  serviceFeeBps: number;
  networkFee: number;
  depositAddress: string;
  image: string;
  iconScale?: number | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExchangeRequestRecord {
  id: string;
  createdAt: string;
  status: string;
  userId?: string | null;
  from_token: string;
  from_network?: string | null;
  from_amount: number;
  to_token: string;
  to_network?: string | null;
  to_amount: number;
  full_name: string;
  email: string;
  phone: string;
  telegram?: string | null;
  wallet_address: string;
  comments?: string | null;
  payment_address: string;
  rate?: number | null;
  service_fee?: number | null;
  network_fee?: number | null;
  quote_expires_at?: string | null;
}

export type NewExchangeRequest = Omit<ExchangeRequestRecord, 'id' | 'createdAt' | 'status'> & {
  status?: string | null;
};

export interface UserPreferences {
  productUpdates: boolean;
  securityAlerts: boolean;
}

export interface ActivityRecord {
  id: string;
  userId: string;
  kind: 'auth' | 'profile' | 'security' | 'kyc' | 'request' | 'support';
  action: string;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface DocumentRecord {
  id: string;
  userId: string;
  storageKey: string;
  originalName: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
}

export interface VerificationRecord {
  userId: string;
  status: 'not_started' | 'pending' | 'approved' | 'rejected';
  updatedAt: string;
  note?: string | null;
}

export type SupportThreadStatus = 'open' | 'closed';
export type SupportMessageKind =
  | 'welcome'
  | 'queued'
  | 'agent_joined'
  | 'closed'
  | 'rating_request'
  | 'inactivity_reminder_1'
  | 'inactivity_reminder_2';

export interface SupportThreadRecord {
  id: string;
  userId: string | null;
  status: SupportThreadStatus;
  createdAt: string;
  updatedAt: string;
  lastMessageAt: string;
  agentAlias: string;
  contactName: string | null;
  contactEmail: string | null;
  contactTelegram: string | null;
  unreadForAdmin: number;
  unreadForUser: number;
  joinedByAdminId: string | null;
  joinedAt: string | null;
  closedByAdminId: string | null;
  closedAt: string | null;
  ratingScore: number | null;
  ratingComment: string | null;
  ratedAt: string | null;
  inactivityStage: 0 | 1 | 2;
  folderId?: string | null;
  adminMuted?: boolean;
  adminNote?: string | null;
  adminNoteAuthorId?: string | null;
  adminNoteUpdatedAt?: string | null;
}

export interface SupportFolderRecord {
  id: string;
  name: string;
  createdByAdminId: string;
  createdAt: string;
  updatedAt: string;
}

export interface SupportMessageRecord {
  id: string;
  threadId: string;
  sender: 'user' | 'admin' | 'system';
  authorId: string | null;
  text: string;
  createdAt: string;
  readAt: string | null;
  kind: SupportMessageKind | null;
  editedAt?: string | null;
  editedByAdminId?: string | null;
}
