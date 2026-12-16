import type { ApiResponse, GenerateRequest, GenerateResponse, GenerationUsage } from './types';
import { storage } from './storage';
import { isExpiringSoon, refreshSession, type RefreshResult } from './session';

const API_BASE_URL = 'https://newsjack.cc/api';

export const SESSION_ENDED_STATUS = 401;

const SESSION_ENDED: ApiResponse<never> = {
  error: 'Your NewsJack session has ended. Connect the extension again.',
  status: SESSION_ENDED_STATUS,
};

const REFRESH_UNAVAILABLE: ApiResponse<never> = {
  error: 'Could not renew your NewsJack session. Check your connection and try again.',
  status: 0,
};

async function runRefresh(): Promise<RefreshResult> {
  const [config, refreshToken] = await Promise.all([
    storage.getAuthConfig(),
    storage.getRefreshToken(),
  ]);
  const result: RefreshResult =
    config && refreshToken ? await refreshSession(config, refreshToken) : { kind: 'revoked' };

  if (result.kind === 'refreshed') await storage.setTokens(result.tokens);
  if (result.kind === 'revoked') await storage.clearSession();
  return result;
}

// Supabase rotates the refresh token on use, so concurrent calls share one exchange.
let inflightRefresh: Promise<RefreshResult> | null = null;

function refreshOnce(): Promise<RefreshResult> {
  inflightRefresh ??= runRefresh().finally(() => {
    inflightRefresh = null;
  });
  return inflightRefresh;
}

async function currentAccessToken(): Promise<string | null> {
  const token = await storage.getAccessToken();
  if (!token || !isExpiringSoon(token, Date.now())) return token;
  if (!(await storage.getAuthConfig())) return token;

  const result = await refreshOnce();
  if (result.kind === 'refreshed') return result.tokens.accessToken;
  return result.kind === 'revoked' ? null : token;
}

function send(endpoint: string, options: RequestInit, token: string | null): Promise<Response> {
  return fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
}

async function toApiResponse<T>(response: Response): Promise<ApiResponse<T>> {
  const data = await response.json();
  if (response.ok) return { data, status: response.status };
  return { error: data.message || data.error || 'Request failed', status: response.status };
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
  try {
    const response = await send(endpoint, options, await currentAccessToken());
    if (response.status !== 401) return toApiResponse<T>(response);

    const refreshed = await refreshOnce();
    if (refreshed.kind === 'revoked') return SESSION_ENDED;
    if (refreshed.kind === 'unavailable') return REFRESH_UNAVAILABLE;

    const retried = await send(endpoint, options, refreshed.tokens.accessToken);
    if (retried.status !== 401) return toApiResponse<T>(retried);
    await storage.clearSession();
    return SESSION_ENDED;
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Network error',
      status: 0,
    };
  }
}

export const api = {
  generate(body: GenerateRequest): Promise<ApiResponse<GenerateResponse>> {
    return request('/generate', { method: 'POST', body: JSON.stringify(body) });
  },

  getUsage(): Promise<ApiResponse<GenerationUsage>> {
    return request('/usage');
  },
};
