export interface UserPreferences {
  productUpdates: boolean;
  securityAlerts: boolean;
}

export interface AuthUser {
  id: string;
  email: string;
  name?: string | null;
  phone?: string | null;
  company?: string | null;
  avatarUrl?: string | null;
  preferences?: UserPreferences;
  role: 'user' | 'admin';
  status: 'active' | 'banned';
  bannedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponsePayload {
  user: AuthUser;
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
}
