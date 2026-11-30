import { safeStorage } from '@/store/safeStorage';

import { apiBaseUrl, isApiConfigured } from './env';

/**
 * Cloudflare Workers API istemcisi.
 *
 * - Jeton cihazda saklanır, her istekte `Authorization: Bearer` olarak gider.
 * - Sunucu yanıt vermezse sahte veri üretilmez; çağıran taraf hatayı gösterir.
 * - XP ve puan istemciden gönderilmez; yalnızca okunur.
 */

export { isApiConfigured };

const STORAGE_KEY = 'dg.api.session';
const TIMEOUT_MS = 12_000;

export type ApiUser = { id: string; email: string; username: string };
export type ApiSession = { token: string; expiresAt: string | null; user: ApiUser };

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

type RequestOptions = { method?: 'GET' | 'POST' | 'DELETE'; body?: unknown; token?: string | null };

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (!isApiConfigured) throw new ApiError(0, 'not_configured', 'API adresi tanımlı değil');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${apiBaseUrl}${path}`, {
      method: options.method ?? 'GET',
      headers: {
        'content-type': 'application/json',
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    });

    const text = await response.text();
    const parsed: unknown = text ? JSON.parse(text) : null;

    if (!response.ok) {
      const data = (parsed ?? {}) as { error?: string; message?: string };
      throw new ApiError(response.status, data.error ?? 'http_error', data.message ?? `HTTP ${response.status}`);
    }
    return parsed as T;
  } finally {
    clearTimeout(timer);
  }
}

const auth = (token: string) => ({ token });

export const api = {
  /** Sunucunun ayakta ve veritabanının erişilebilir olduğunu doğrular. */
  health: () => request<{ ok: boolean; db: string; time: string }>('/healthz'),

  signUp: (input: { email: string; username: string; password: string }) =>
    request<ApiSession>('/v1/auth/signup', { method: 'POST', body: input }),

  signIn: (input: { email: string; password: string }) =>
    request<ApiSession>('/v1/auth/login', { method: 'POST', body: input }),

  logout: (token: string) => request<{ ok: true }>('/v1/auth/logout', { method: 'POST', ...auth(token) }),

  me: (token: string) =>
    request<{ user: ApiUser; profile: { daily_goal_seconds: number } | null }>('/v1/me', auth(token)),

  deleteAccount: (token: string) => request<{ ok: true }>('/v1/me', { method: 'DELETE', ...auth(token) }),

  xp: (token: string) =>
    request<{ total: number; level: { level: number; remaining: number; progress: number; isMax: boolean } }>(
      '/v1/xp',
      auth(token),
    ),

  claimXp: (token: string) =>
    request<{ awarded: number; total: number; level: { level: number; remaining: number; progress: number; isMax: boolean } }>(
      '/v1/xp/claim',
      { method: 'POST', ...auth(token) },
    ),

  syncUsage: (
    token: string,
    days: readonly { date: string; totalSeconds: number; goalSeconds: number }[],
  ) => request<{ saved: number; rejected: number }>('/v1/usage/daily', { method: 'POST', body: { days }, ...auth(token) }),

  usage: (token: string, from: string, to: string) =>
    request<{ days: { usage_date: string; total_seconds: number; goal_seconds: number }[] }>(
      `/v1/usage/daily?from=${from}&to=${to}`,
      auth(token),
    ),

  leaderboard: (token: string, weekStart?: string) =>
    request<{
      weekStart: string;
      entries: {
        userId: string;
        username: string;
        displayName: string;
        daysTracked: number;
        daysGoalMet: number;
        score: number;
        rank: number;
      }[];
      note: string;
    }>(`/v1/leaderboard${weekStart ? `?week=${weekStart}` : ''}`, auth(token)),

  searchFriends: (token: string, query: string) =>
    request<{ results: { userId: string; username: string; displayName: string; avatarUrl: string | null }[] }>(
      `/v1/friends/search?q=${encodeURIComponent(query)}`,
      auth(token),
    ),

  friendRequest: (token: string, username: string) =>
    request<{ ok: true; status: string }>('/v1/friends/request', { method: 'POST', body: { username }, ...auth(token) }),

  friendRequests: (token: string) =>
    request<{ requests: { userId: string; username: string; displayName: string; createdAt: string }[] }>(
      '/v1/friends/requests',
      auth(token),
    ),

  acceptFriend: (token: string, username: string) =>
    request<{ ok: true; status: string }>('/v1/friends/accept', { method: 'POST', body: { username }, ...auth(token) }),

  entitlement: (token: string) =>
    request<{ pro: boolean; family: boolean; expiresAt: string | null; purchaseEnabled: boolean; note: string }>(
      '/v1/entitlement',
      auth(token),
    ),

  /** Saklanan oturumu okur; süresi dolmuş jetonu temizler. */
  async loadStoredSession(): Promise<ApiSession | null> {
    const raw = await safeStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as ApiSession;
      if (!parsed?.token || !parsed.user?.id) return null;
      if (parsed.expiresAt && Date.parse(parsed.expiresAt) <= Date.now()) {
        await safeStorage.removeItem(STORAGE_KEY);
        return null;
      }
      return parsed;
    } catch {
      await safeStorage.removeItem(STORAGE_KEY);
      return null;
    }
  },

  async saveSession(session: ApiSession): Promise<void> {
    await safeStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  },

  async clearSession(): Promise<void> {
    await safeStorage.removeItem(STORAGE_KEY);
  },
};
