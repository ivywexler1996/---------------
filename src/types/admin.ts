import type { AuthUser } from './auth';
import type {
  AccountActivity,
  AccountDocument,
  AccountSession,
  ExchangeRequestSummary,
  VerificationStatus
} from './account';
import type { SupportThread } from './support';
import type { AssetOption } from './token';

export interface AdminAssetSuggestion {
  id: string;
  symbol: string;
  name: string;
  image: string;
  marketCapRank: number | null;
}

export interface AdminKycEntry {
  user: AuthUser;
  verification: {
    userId: string;
    status: VerificationStatus;
    updatedAt: string;
    note?: string | null;
  };
  documents: AccountDocument[];
}

export interface AdminKycUpdateResponse extends AdminKycEntry {}

export interface AdminRequestsEntry {
  request: ExchangeRequestSummary;
  user: AuthUser | null;
}

export interface AdminRequestFilters {
  status?: string;
  email?: string;
  fromToken?: string;
  toToken?: string;
  minAmount?: number;
  maxAmount?: number;
  fromDate?: string;
  toDate?: string;
}

export interface AdminUsersEntry {
  users: AuthUser[];
}

export interface UpdateKycStatusPayload {
  status: 'approved' | 'rejected';
  note?: string;
}

export interface UpdateRequestStatusPayload {
  status: string;
}

export interface AdminUserSummary {
  user: AuthUser;
  kyc: {
    status: VerificationStatus;
    updatedAt: string;
    note?: string | null;
  };
  documents: AccountDocument[];
  sessions: AccountSession[];
  stats: {
    totalRequests: number;
    pendingRequests: number;
    completedRequests: number;
    cancelledRequests: number;
    failedRequests: number;
    lastActivityAt: string | null;
    lastLoginAt: string | null;
  };
  recentRequests: ExchangeRequestSummary[];
  recentActivity: AccountActivity[];
}

export interface AdminSupportThreadEntry {
  thread: SupportThread;
  user: AuthUser | null;
}

export interface AdminSupportFolder {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAssetEntry extends AssetOption {
  active: boolean;
  defaultDepositAddress: string;
  override?: {
    depositAddress?: string | null;
    active?: boolean;
    updatedAt: string;
  } | null;
}

export interface CreateAdminAssetPayload {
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
  iconScale?: number;
  active?: boolean;
}
