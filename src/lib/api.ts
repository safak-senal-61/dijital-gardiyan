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

export type ApiUser = {
  id: string;
  email: string;
  username: string;
  emailVerified?: boolean;
  emailVerifiedAt?: string | null;
};
export type ApiLevel = { level: number; remaining: number; progress: number; isMax: boolean };
export type ApiSettings = {
  dailyGoalSeconds: number;
  language: string;
  theme: string;
  notifications: Record<string, boolean>;
  privacy: Record<string, boolean>;
  updatedAt: string | null;
};
export type ApiLimit = {
  id: string;
  appIdentifier: string;
  appDisplayName: string;
  dailyLimitSeconds: number;
  schedule: { days?: number[]; start?: string; end?: string };
  enabled: boolean;
  updatedAt: string;
};
export type ApiFocusSession = {
  id: string;
  plannedSeconds: number;
  actualSeconds: number;
  startedAt: string;
  completedAt: string | null;
  status: 'running' | 'completed' | 'cancelled';
  xpAwarded: number;
};
export type ApiSession = { token: string; expiresAt: string | null; user: ApiUser };

/** Sunucunun cron ile ürettiği haftalık özet (uydurma alan yok). */
export type ApiWeeklySummary = {
  weekStart: string;
  weekEnd: string;
  daysTracked: number;
  daysGoalMet: number;
  totalSeconds: number;
  averageSeconds: number;
  goalSeconds: number;
  bestDay: { date: string; totalSeconds: number } | null;
  worstDay: { date: string; totalSeconds: number } | null;
  improved: boolean;
  score: number;
  parts: { goals: number; focus: number; tasks: number; improvement: number };
};

export type ApiTask = {
  key: 'focus_25' | 'focus_120' | 'deep_45' | 'goal_3' | 'goal_all';
  done: boolean;
  current: number;
  goal: number;
  unit: 'minutes' | 'days';
};

export type ApiTasks = {
  weekStart: string;
  weekEnd: string;
  tasks: ApiTask[];
  completed: number;
  metrics: { focusMinutes: number; longestSessionMinutes: number; goalDays: number; trackedDays: number };
  note: string;
};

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

  forgotPassword: (email: string) =>
    request<{ ok: boolean; message: string }>('/v1/auth/password/forgot', { method: 'POST', body: { email } }),

  resetPassword: (input: { email: string; code: string; newPassword: string }) =>
    request<{ ok: boolean; message: string }>('/v1/auth/password/reset', { method: 'POST', body: input }),

  sendVerificationEmail: (token: string) =>
    request<{ ok: boolean; alreadyVerified?: boolean; message?: string }>('/v1/auth/email/send', {
      method: 'POST',
      ...auth(token),
    }),

  verifyEmail: (token: string, code: string) =>
    request<{ ok: boolean; emailVerified?: boolean; emailVerifiedAt?: string }>('/v1/auth/email/verify', {
      method: 'POST',
      body: { code },
      ...auth(token),
    }),

  me: (token: string) =>
    request<{ user: ApiUser; profile: { daily_goal_seconds: number } | null }>('/v1/me', auth(token)),

  deleteAccount: (token: string) => request<{ ok: true }>('/v1/me', { method: 'DELETE', ...auth(token) }),

  exportMyData: (token: string) => request<Record<string, unknown>>('/v1/me/export', auth(token)),

  saveReportToCloud: (token: string, format: 'html' | 'json', content: string) =>
    request<{ ok: boolean; id: string; key: string; format: string; url: string }>('/v1/reports', {
      method: 'POST',
      body: { format, content },
      ...auth(token),
    }),

  listCloudReports: (token: string) =>
    request<{ reports: { name: string; size: number; uploadedAt: string }[] }>('/v1/reports', auth(token)),

  lookupAppCatalog: (token: string, query: string, packageId?: string) =>
    request<{ match: { name: string; artworkUrl: string | null; bundleId: string | null } | null; cached?: boolean }>(
      `/v1/apps/lookup?q=${encodeURIComponent(query)}${packageId ? `&package=${encodeURIComponent(packageId)}` : ''}`,
      auth(token),
    ),

  /** Sunucudan gönderilen push'ların hazır olup olmadığı (anahtarlar gizli). */
  pushStatus: (token: string) =>
    request<{
      configured: boolean;
      appIdSet: boolean;
      restKeySet: boolean;
      lastSeenAt: string | null;
      lastPushAt: string | null;
      dailyRecallHourUtc: number;
    }>('/v1/push/status', auth(token)),

  /** Kendine test push'u gönderir; kurulumu cihazda doğrulamanın en hızlı yolu. */
  pushTest: (token: string) =>
    request<{ ok: boolean; configured: boolean; status: number | null; message?: string }>(
      '/v1/push/test',
      { method: 'POST', ...auth(token) },
    ),

  tasks: (token: string) => request<ApiTasks>('/v1/tasks', auth(token)),

  weeklySummary: (token: string, week?: string) =>
    request<{ summary: ApiWeeklySummary; complete: boolean; sealedByCron: boolean }>(
      `/v1/summary/weekly${week ? `?week=${encodeURIComponent(week)}` : ''}`,
      auth(token),
    ),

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
        focusMinutes: number;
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

  friends: (token: string) =>
    request<{ friends: { userId: string; username: string; displayName: string; since: string }[] }>(
      '/v1/friends',
      auth(token),
    ),

  removeFriend: (token: string, username: string) =>
    request<{ ok: true; deleted: number }>(`/v1/friends?username=${encodeURIComponent(username)}`, {
      method: 'DELETE',
      ...auth(token),
    }),

  acceptFriend: (token: string, username: string) =>
    request<{ ok: true; status: string }>('/v1/friends/accept', { method: 'POST', body: { username }, ...auth(token) }),

  entitlement: (token: string) =>
    request<{ pro: boolean; family: boolean; expiresAt: string | null; purchaseEnabled: boolean; note: string }>(
      '/v1/entitlement',
      auth(token),
    ),

  settings: (token: string) =>
    request<{ settings: ApiSettings; stored: boolean }>('/v1/settings', auth(token)),

  updateSettings: (
    token: string,
    input: Partial<Pick<ApiSettings, 'dailyGoalSeconds' | 'language' | 'theme'>> & {
      notifications?: Record<string, boolean>;
      privacy?: Record<string, boolean>;
    },
  ) => request<{ settings: ApiSettings; stored: boolean }>('/v1/settings', { method: 'POST', body: input, ...auth(token) }),

  syncAppUsage: (
    token: string,
    days: readonly { date: string; apps: readonly { id: string; name: string; seconds: number }[] }[],
  ) => request<{ saved: number; rejected: number; apps: number }>('/v1/usage/apps', { method: 'POST', body: { days }, ...auth(token) }),

  appUsage: (token: string, from: string, to: string) =>
    request<{ days: { date: string; apps: { id: string; name: string; seconds: number }[]; totalSeconds: number }[] }>(
      `/v1/usage/apps?from=${from}&to=${to}`,
      auth(token),
    ),

  limits: (token: string) => request<{ limits: ApiLimit[] }>('/v1/limits', auth(token)),

  saveLimits: (
    token: string,
    limits: readonly {
      appIdentifier: string;
      appDisplayName?: string;
      dailyLimitSeconds: number;
      schedule?: { days?: number[]; start?: string; end?: string };
      enabled?: boolean;
    }[],
  ) => request<{ saved: number }>('/v1/limits', { method: 'POST', body: { limits }, ...auth(token) }),

  deleteLimit: (token: string, appIdentifier: string) =>
    request<{ ok: true; deleted: number }>(`/v1/limits?app=${encodeURIComponent(appIdentifier)}`, {
      method: 'DELETE',
      ...auth(token),
    }),

  startFocus: (token: string, plannedSeconds: number) =>
    request<{ session: ApiFocusSession }>('/v1/focus/start', { method: 'POST', body: { plannedSeconds }, ...auth(token) }),

  completeFocus: (token: string, sessionId: string, actualSeconds: number) =>
    request<{
      session: ApiFocusSession;
      awarded: number;
      total: number;
      level: ApiLevel;
      unlocked: string[];
    }>('/v1/focus/complete', { method: 'POST', body: { sessionId, actualSeconds }, ...auth(token) }),

  cancelFocus: (token: string, sessionId: string) =>
    request<{ ok: true }>('/v1/focus/cancel', { method: 'POST', body: { sessionId }, ...auth(token) }),

  focusWeek: (token: string, weekStart?: string) =>
    request<{
      weekStart: string;
      weekEnd: string;
      sessions: ApiFocusSession[];
      summary: { sessions: number; minutes: number; xp: number; cancelled: number };
    }>(`/v1/focus${weekStart ? `?week=${weekStart}` : ''}`, auth(token)),

  achievements: (token: string) =>
    request<{
      metrics: { goalDays: number; streak: number; focusSessions: number; focusMinutes: number };
      achievements: {
        code: string;
        title: string;
        description: string;
        icon: string;
        target: number;
        progress: number;
        unlockedAt: string | null;
      }[];
      unlockedCount: number;
    }>('/v1/achievements', auth(token)),

  challenges: (token: string) =>
    request<{
      challenges: {
        id: string;
        title: string;
        description: string;
        type: string;
        startDate: string;
        endDate: string;
        status: string;
        creatorId: string;
        participants: number;
        joined: boolean;
      }[];
    }>('/v1/challenges', auth(token)),

  createChallenge: (
    token: string,
    input: { title: string; description?: string; startDate: string; endDate: string; type?: 'discipline' | 'focus' | 'custom' },
  ) => request<{ challenge: { id: string } }>('/v1/challenges', { method: 'POST', body: input, ...auth(token) }),

  challenge: (token: string, id: string) =>
    request<{
      challenge: { id: string; title: string; description: string; startDate: string; endDate: string; status: string };
      joined: boolean;
      standings: {
        userId: string;
        username: string;
        displayName: string;
        score: number;
        daysTracked: number;
        daysGoalMet: number;
        focusMinutes: number;
        rank: number;
      }[];
      me: { rank: number; score: number } | null;
      note?: string;
    }>(`/v1/challenges/${id}`, auth(token)),

  joinChallenge: (token: string, id: string) =>
    request<{ ok: true; joined: boolean; alreadyMember: boolean }>(`/v1/challenges/${id}/join`, {
      method: 'POST',
      ...auth(token),
    }),

  leaveChallenge: (token: string, id: string) =>
    request<{ ok: true }>(`/v1/challenges/${id}/leave`, { method: 'POST', ...auth(token) }),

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
