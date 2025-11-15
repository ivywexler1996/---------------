import type { AuthResponsePayload, AuthUser, UserPreferences } from '../types/auth';
import type {
  AccountSession,
  ActivityResponse,
  VerificationSummary,
  AccountDocument,
  ExchangeRequestSummary
} from '../types/account';
import type {
  AdminKycEntry,
  AdminKycUpdateResponse,
  AdminRequestsEntry,
  AdminRequestFilters,
  AdminUsersEntry,
  AdminUserSummary,
  AdminSupportThreadEntry,
  AdminSupportFolder,
  AdminAssetEntry,
  AdminAssetSuggestion,
  CreateAdminAssetPayload,
  UpdateKycStatusPayload,
  UpdateRequestStatusPayload
} from '../types/admin';
import type { SupportMessage, SupportThread } from '../types/support';
import type { AssetOption } from '../types/token';

const DEFAULT_BASE_URL = 'http://localhost:3001';

const computeApiBaseUrl = () => {
  const provided = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || DEFAULT_BASE_URL;

  try {
    const url = new URL(provided);
    if (typeof window !== 'undefined') {
      const isLocalHost = (hostname: string) => ['localhost', '127.0.0.1', '::1'].includes(hostname);
      if (isLocalHost(url.hostname) && isLocalHost(window.location.hostname) && url.hostname !== window.location.hostname) {
        url.hostname = window.location.hostname;
        return url.toString();
      }
    }
    return url.toString();
  } catch (error) {
    console.warn('[api] Failed to parse VITE_API_BASE_URL, falling back to provided value', error);
    return provided;
  }
};

const apiBaseUrl = computeApiBaseUrl();

const joinUrl = (path: string) => {
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  return `${apiBaseUrl.replace(/\/+$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
};

const authHeader = (token: string) => ({ Authorization: `Bearer ${token}` });

interface RequestOptions extends RequestInit {
  skipJson?: boolean;
}

const request = async <T>(path: string, options: RequestOptions = {}): Promise<T> => {
  const { skipJson, headers, ...rest } = options;
  const isFormData = typeof FormData !== 'undefined' && rest.body instanceof FormData;
  let response: Response;

  try {
    const headersInit = new Headers(headers as HeadersInit | undefined);
    if (!isFormData && !headersInit.has('Content-Type')) {
      headersInit.set('Content-Type', 'application/json');
    }

    response = await fetch(joinUrl(path), {
      credentials: 'include',
      headers: headersInit,
      ...rest
    });
  } catch (err) {
    const baseError = err instanceof Error ? err : new Error(String(err));
    const normalizedMessage = (() => {
      const raw = baseError.message ?? '';
      if (
        baseError.name === 'TypeError' ||
        raw === 'Failed to fetch' ||
        raw.toLowerCase().includes('network')
      ) {
        return 'Не удалось связаться с сервером. Проверьте подключение и попробуйте снова.';
      }
      return raw || 'Произошла сетевая ошибка.';
    })();
    const wrappedError = new Error(normalizedMessage);
    (wrappedError as Error & { cause?: unknown; silent?: boolean }).cause = baseError;
    (wrappedError as Error & { cause?: unknown; silent?: boolean }).silent = true;
    console.error('[api] Network error', wrappedError);
    throw wrappedError;
  }

  if (skipJson) {
    return response as unknown as T;
  }

  const isJson = response.headers.get('content-type')?.includes('application/json');
  const payload = isJson ? await response.json() : null;

  if (!response.ok) {
    const message = payload?.message || `Request failed with status ${response.status}`;
    const error = new Error(message);
    (error as Error & { status?: number; details?: unknown }).status = response.status;
    (error as Error & { status?: number; details?: unknown }).details = payload;
    throw error;
  }

  return payload as T;
};

export const requestSafe = async <T>(path: string, options: RequestOptions = {}): Promise<T | null> => {
  try {
    return await request<T>(path, options);
  } catch (error) {
    if ((error as Error & { silent?: boolean }).silent) {
      return null;
    }
    throw error;
  }
};

export interface AuthCredentials {
  email: string;
  password: string;
  name?: string;
}

export const authApi = {
  register: (payload: AuthCredentials) =>
    request<AuthResponsePayload>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  login: (payload: AuthCredentials) =>
    request<AuthResponsePayload>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  refresh: () =>
    request<AuthResponsePayload>('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({})
    }),
  logout: () =>
    request<Response>('/auth/logout', {
      method: 'POST',
      skipJson: true
    }),
  me: (accessToken: string) =>
    request<{ user: AuthResponsePayload['user'] }>('/auth/me', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    }),
  updateProfile: (accessToken: string, payload: { name?: string; phone?: string | null; company?: string | null }) =>
    request<{ user: AuthResponsePayload['user'] }>('/auth/profile', {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`
      },
      body: JSON.stringify(payload)
    }),
  changePassword: (
    accessToken: string,
    payload: { currentPassword: string; newPassword: string }
  ) =>
    request<AuthResponsePayload>('/auth/change-password', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`
      },
      body: JSON.stringify(payload)
    }),
  uploadAvatar: (accessToken: string, file: File) => {
    const formData = new FormData();
    formData.append('avatar', file);
    return request<{ user: AuthResponsePayload['user'] }>('/auth/avatar', {
      method: 'POST',
      headers: authHeader(accessToken),
      body: formData
    });
  },
  deleteAvatar: (accessToken: string) =>
    request<{ user: AuthResponsePayload['user'] }>('/auth/avatar', {
      method: 'DELETE',
      headers: authHeader(accessToken)
    }),
  listSessions: (accessToken: string) =>
    request<{ sessions: AccountSession[] }>('/auth/sessions', {
      method: 'GET',
      headers: authHeader(accessToken)
    }),
  revokeOtherSessions: (accessToken: string) =>
    request<Response>('/auth/sessions', {
      method: 'DELETE',
      headers: authHeader(accessToken),
      skipJson: true
    }),
  revokeSession: (accessToken: string, sessionId: string) =>
    request<Response>(`/auth/sessions/${sessionId}`, {
      method: 'DELETE',
      headers: authHeader(accessToken),
      skipJson: true
    })
};

export const accountApi = {
  getPreferences: (accessToken: string) =>
    request<{ preferences: UserPreferences }>('/account/preferences', {
      method: 'GET',
      headers: authHeader(accessToken)
    }),
  updatePreferences: (accessToken: string, preferences: Partial<UserPreferences>) =>
    request<{ preferences: UserPreferences }>('/account/preferences', {
      method: 'PUT',
      headers: authHeader(accessToken),
      body: JSON.stringify(preferences)
    }),
  getActivity: (
    accessToken: string,
    params: { limit?: number; cursor?: string | null } = {}
  ) => {
    const search = new URLSearchParams();
    if (params.limit) {
      search.set('limit', String(params.limit));
    }
    if (params.cursor) {
      search.set('cursor', params.cursor);
    }
    const query = search.toString();
    const url = query ? `/account/activity?${query}` : '/account/activity';
    return request<ActivityResponse>(url, {
      method: 'GET',
      headers: authHeader(accessToken)
    });
  }
};

export const kycApi = {
  getStatus: (accessToken: string) =>
    request<VerificationSummary>('/kyc/status', {
      method: 'GET',
      headers: authHeader(accessToken)
    }),
  uploadDocuments: (accessToken: string, files: File[]) => {
    if (!files.length) {
      throw new Error('Выберите файлы для загрузки.');
    }
    const formData = new FormData();
    for (const file of files) {
      formData.append('files', file);
    }
    return request<{ documents: AccountDocument[] }>('/kyc/documents', {
      method: 'POST',
      headers: authHeader(accessToken),
      body: formData
    });
  },
  deleteDocument: (accessToken: string, documentId: string) =>
    request<{ documents: AccountDocument[] }>(`/kyc/documents/${documentId}`, {
      method: 'DELETE',
      headers: authHeader(accessToken)
    }),
  submitForReview: (accessToken: string) =>
    request<VerificationSummary>('/kyc/status', {
      method: 'POST',
      headers: authHeader(accessToken),
      body: JSON.stringify({ status: 'pending' })
    })
};

export const adminApi = {
  getKycEntries: (accessToken: string, params: { status?: string } = {}) => {
    const search = new URLSearchParams();
    if (params.status) {
      search.set('status', params.status);
    }
    const query = search.toString();
    const url = query ? `/admin/kyc?${query}` : '/admin/kyc';
    return request<{ entries: AdminKycEntry[] }>(url, {
      method: 'GET',
      headers: authHeader(accessToken)
    });
  },
  updateKycStatus: (accessToken: string, userId: string, payload: UpdateKycStatusPayload) =>
    request<AdminKycUpdateResponse>(
      `/admin/kyc/${userId}/status`,
      {
        method: 'POST',
        headers: authHeader(accessToken),
        body: JSON.stringify(payload)
      }
    ),
  getRequests: (accessToken: string, params: AdminRequestFilters = {}) => {
    const search = new URLSearchParams();
    if (params.status) {
      search.set('status', params.status);
    }
    if (params.email) {
      search.set('email', params.email);
    }
    if (params.fromToken) {
      search.set('fromToken', params.fromToken);
    }
    if (params.toToken) {
      search.set('toToken', params.toToken);
    }
    if (typeof params.minAmount === 'number') {
      search.set('minAmount', String(params.minAmount));
    }
    if (typeof params.maxAmount === 'number') {
      search.set('maxAmount', String(params.maxAmount));
    }
    if (params.fromDate) {
      search.set('fromDate', params.fromDate);
    }
    if (params.toDate) {
      search.set('toDate', params.toDate);
    }
    const query = search.toString();
    const url = query ? `/admin/requests?${query}` : '/admin/requests';
    return request<{ requests: AdminRequestsEntry[] }>(url, {
      method: 'GET',
      headers: authHeader(accessToken)
    });
  },
  searchAssets: (accessToken: string, query: string) => {
    const search = new URLSearchParams();
    search.set('query', query);
    return request<{ coins: AdminAssetSuggestion[] }>(`/admin/asset-catalog/search?${search.toString()}`, {
      method: 'GET',
      headers: authHeader(accessToken)
    });
  },
  createAsset: (accessToken: string, payload: CreateAdminAssetPayload) =>
    request<{ asset: AdminAssetEntry }>(`/admin/assets`, {
      method: 'POST',
      headers: authHeader(accessToken),
      body: JSON.stringify(payload)
    }),
  updateRequestStatus: (accessToken: string, requestId: string, payload: UpdateRequestStatusPayload) =>
    request<AdminRequestsEntry>(`/admin/requests/${requestId}/status`, {
      method: 'PATCH',
      headers: authHeader(accessToken),
      body: JSON.stringify(payload)
    }),
  getUsers: (accessToken: string, params: { query?: string } = {}) => {
    const search = new URLSearchParams();
    if (params.query) {
      search.set('query', params.query);
    }
    const query = search.toString();
    const url = query ? `/admin/users?${query}` : '/admin/users';
    return request<AdminUsersEntry>(url, {
      method: 'GET',
      headers: authHeader(accessToken)
    });
  },
  getUserSummary: (accessToken: string, userId: string) =>
    request<AdminUserSummary>(`/admin/users/${userId}/summary`, {
      method: 'GET',
      headers: authHeader(accessToken)
    }),
  getSupportThreads: (
    accessToken: string,
    params: { status?: 'open' | 'closed'; search?: string; folderId?: string } = {}
  ) => {
    const search = new URLSearchParams();
    if (params.status) {
      search.set('status', params.status);
    }
    if (params.search) {
      search.set('search', params.search);
    }
    if (params.folderId !== undefined) {
      search.set('folderId', params.folderId);
    }
    const query = search.toString();
    const url = query ? `/admin/support/threads?${query}` : '/admin/support/threads';
    return request<{ threads: AdminSupportThreadEntry[] }>(url, {
      method: 'GET',
      headers: authHeader(accessToken)
    });
  },
  getSupportMessages: (accessToken: string, threadId: string, params: { since?: string } = {}) => {
    const search = new URLSearchParams();
    if (params.since) {
      search.set('since', params.since);
    }
    const query = search.toString();
    const url = query ? `/admin/support/threads/${threadId}/messages?${query}` : `/admin/support/threads/${threadId}/messages`;
    return request<{ messages: SupportMessage[] }>(url, {
      method: 'GET',
      headers: authHeader(accessToken)
    });
  },
  sendSupportMessage: (accessToken: string, threadId: string, text: string) =>
    request<{ message: SupportMessage }>(`/admin/support/threads/${threadId}/messages`, {
      method: 'POST',
      headers: authHeader(accessToken),
      body: JSON.stringify({ text })
    }),
  updateSupportMessage: (accessToken: string, threadId: string, messageId: string, text: string) =>
    request<{ message: SupportMessage }>(`/admin/support/threads/${threadId}/messages/${messageId}`, {
      method: 'PATCH',
      headers: authHeader(accessToken),
      body: JSON.stringify({ text })
    }),
  deleteSupportThread: (accessToken: string, threadId: string) =>
    request<Response>(`/admin/support/threads/${threadId}`, {
      method: 'DELETE',
      headers: authHeader(accessToken),
      skipJson: true
    }),
  getSupportFolders: (accessToken: string) =>
    request<{ folders: AdminSupportFolder[] }>('/admin/support/folders', {
      method: 'GET',
      headers: authHeader(accessToken)
    }),
  createSupportFolder: (accessToken: string, name: string) =>
    request<{ folder: AdminSupportFolder }>('/admin/support/folders', {
      method: 'POST',
      headers: authHeader(accessToken),
      body: JSON.stringify({ name })
    }),
  renameSupportFolder: (accessToken: string, folderId: string, name: string) =>
    request<{ folder: AdminSupportFolder }>(`/admin/support/folders/${folderId}`, {
      method: 'PATCH',
      headers: authHeader(accessToken),
      body: JSON.stringify({ name })
    }),
  deleteSupportFolder: (accessToken: string, folderId: string) =>
    request<Response>(`/admin/support/folders/${folderId}`, {
      method: 'DELETE',
      headers: authHeader(accessToken),
      skipJson: true
    }),
  assignSupportThreadFolder: (accessToken: string, threadId: string, folderId: string | null) =>
    request<{ thread: SupportThread }>(`/admin/support/threads/${threadId}/folder`, {
      method: 'PATCH',
      headers: authHeader(accessToken),
      body: JSON.stringify({ folderId })
    }),
  setSupportThreadMuted: (accessToken: string, threadId: string, muted: boolean) =>
    request<{ thread: SupportThread }>(`/admin/support/threads/${threadId}/mute`, {
      method: 'PATCH',
      headers: authHeader(accessToken),
      body: JSON.stringify({ muted })
    }),
  updateSupportThreadNote: (accessToken: string, threadId: string, note: string | null) =>
    request<{ thread: SupportThread }>(`/admin/support/threads/${threadId}/note`, {
      method: 'PATCH',
      headers: authHeader(accessToken),
      body: JSON.stringify({ note })
    }),
  closeSupportThread: (accessToken: string, threadId: string) =>
    request<{ thread: SupportThread }>(`/admin/support/threads/${threadId}/close`, {
      method: 'PATCH',
      headers: authHeader(accessToken)
    }),
  markSupportThreadRead: (accessToken: string, threadId: string) =>
    request<{ thread: SupportThread }>(`/admin/support/threads/${threadId}/read`, {
      method: 'PATCH',
      headers: authHeader(accessToken)
    }),
  joinSupportThread: (accessToken: string, threadId: string) =>
    request<{ thread: SupportThread }>(`/admin/support/threads/${threadId}/join`, {
      method: 'POST',
      headers: authHeader(accessToken)
    }),
  getAssets: (accessToken: string) =>
    request<{ assets: AdminAssetEntry[] }>('/admin/assets', {
      method: 'GET',
      headers: authHeader(accessToken)
    }),
  updateAsset: (
    accessToken: string,
    assetId: string,
    payload: { depositAddress?: string | null; active?: boolean }
  ) =>
    request<{ asset: AdminAssetEntry }>(`/admin/assets/${assetId}`, {
      method: 'PATCH',
      headers: authHeader(accessToken),
      body: JSON.stringify(payload)
    }),
  banUser: (accessToken: string, userId: string, payload: { reason?: string }) =>
    request<{ user: AuthUser }>(`/admin/users/${userId}/ban`, {
      method: 'POST',
      headers: authHeader(accessToken),
      body: JSON.stringify(payload)
    }),
  unbanUser: (accessToken: string, userId: string) =>
    request<{ user: AuthUser }>(`/admin/users/${userId}/unban`, {
      method: 'POST',
      headers: authHeader(accessToken)
    }),
  deleteUser: (accessToken: string, userId: string) =>
    request<Response>(`/admin/users/${userId}`, {
      method: 'DELETE',
      headers: authHeader(accessToken),
      skipJson: true
    })
};

export { apiBaseUrl as API_BASE_URL };

export interface ExchangeRequestPayload {
  from_token: string;
  from_network?: string;
  from_amount: number;
  to_token: string;
  to_network?: string;
  to_amount: number;
  full_name: string;
  email: string;
  phone: string;
  telegram?: string;
  wallet_address: string;
  comments?: string;
  payment_address: string;
  rate?: number;
  service_fee?: number;
  network_fee?: number;
  quote_expires_at?: string | null;
  status?: string;
}

export interface ExchangeQuoteRequestPayload {
  from_token: string;
  from_network?: string | null;
  to_token: string;
  to_network?: string | null;
  from_amount: number;
}

export interface ExchangeQuoteResponse {
  quote: {
    rate: string;
    serviceFee: string;
    networkFee: string;
    totalReceive: string;
    expiresAt: string;
    ttlMs: number;
  };
}

export const exchangeApi = {
  create: (payload: ExchangeRequestPayload, accessToken?: string) =>
    request<{ id: string; createdAt: string; status: string }>('/requests', {
      method: 'POST',
      headers: accessToken ? authHeader(accessToken) : undefined,
      body: JSON.stringify(payload)
    }),
  quote: (payload: ExchangeQuoteRequestPayload) =>
    request<ExchangeQuoteResponse>('/requests/quote', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  listMine: (accessToken: string) =>
    request<{ requests: ExchangeRequestSummary[] }>('/requests/mine', {
      method: 'GET',
      headers: authHeader(accessToken)
    })
};

export const assetsApi = {
  list: () =>
    request<{ assets: AssetOption[] }>('/assets', {
      method: 'GET'
    })
};

export interface MarketsRequestParams {
  vs_currency: string;
  per_page: number;
  price_change_percentage?: string;
}

export const marketsApi = {
  fetch: <T>(params: MarketsRequestParams, options: RequestInit = {}) => {
    const search = new URLSearchParams({
      vs_currency: params.vs_currency,
      per_page: String(params.per_page),
      price_change_percentage: params.price_change_percentage ?? '1h,24h'
    });
    return request<T>(`/markets?${search.toString()}`, options);
  }
};

export const pricesApi = {
  fetch: <T>(ids: string[], vsCurrencies: string[] = ['usd']) => {
    const search = new URLSearchParams({
      ids: ids.join(','),
      vs_currencies: vsCurrencies.join(',')
    });
    return request<T>(`/prices?${search.toString()}`);
  }
};

export const supportApi = {
  contact: (payload: { name: string; telegram?: string; email?: string; message: string }) =>
    request<{ message: string }>('/support/contact', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  listThreads: (accessToken: string) =>
    request<{ threads: SupportThread[] }>('/support/threads', {
      method: 'GET',
      headers: authHeader(accessToken)
    }),
  ensureThread: (accessToken: string) =>
    request<{ thread: SupportThread }>('/support/threads', {
      method: 'POST',
      headers: authHeader(accessToken)
    }),
  getThread: (accessToken: string, threadId: string) =>
    request<{ thread: SupportThread }>(`/support/threads/${threadId}`, {
      method: 'GET',
      headers: authHeader(accessToken)
    }),
  getMessages: (accessToken: string, threadId: string, params: { since?: string } = {}) => {
    const search = new URLSearchParams();
    if (params.since) {
      search.set('since', params.since);
    }
    const query = search.toString();
    const url = query ? `/support/threads/${threadId}/messages?${query}` : `/support/threads/${threadId}/messages`;
    return request<{ messages: SupportMessage[] }>(url, {
      method: 'GET',
      headers: authHeader(accessToken)
    });
  },
  sendMessage: (accessToken: string, threadId: string, text: string) =>
    request<{ message: SupportMessage; thread?: SupportThread }>(`/support/threads/${threadId}/messages`, {
      method: 'POST',
      headers: authHeader(accessToken),
      body: JSON.stringify({ text })
    }),
  markThreadRead: (accessToken: string, threadId: string) =>
    request<{ thread: SupportThread }>(`/support/threads/${threadId}/read`, {
      method: 'PATCH',
      headers: authHeader(accessToken)
    }),
  rateThread: (
    accessToken: string,
    threadId: string,
    payload: { score: number; comment?: string }
  ) =>
    request<{ thread: SupportThread }>(`/support/threads/${threadId}/rating`, {
      method: 'PATCH',
      headers: authHeader(accessToken),
      body: JSON.stringify(payload)
    })
};
