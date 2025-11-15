export interface AccountSession {
  id: string;
  createdAt: string;
  expiresAt: string;
  ipAddress: string | null;
  userAgent: string | null;
  current: boolean;
}

export type ActivityKind = 'auth' | 'profile' | 'security' | 'kyc' | 'request';

export interface AccountActivity {
  id: string;
  userId?: string;
  kind: ActivityKind;
  action: string;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface ActivityResponse {
  items: AccountActivity[];
  nextCursor: string | null;
}

export interface AccountDocument {
  id: string;
  userId?: string;
  storageKey: string;
  originalName: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
  url: string;
}

export type VerificationStatus = 'not_started' | 'pending' | 'approved' | 'rejected';

export interface VerificationSummary {
  status: VerificationStatus;
  updatedAt: string;
  note?: string | null;
  documents: AccountDocument[];
}

export interface ExchangeRequestSummary {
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
