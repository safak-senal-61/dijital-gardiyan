/**
 * Dijital Gardiyan API — Cloudflare Workers + D1.
 *
 * Tasarım kuralları:
 * - XP, seviye ve sıralama puanı sunucuda hesaplanır; istemci miktar göndermez.
 * - Kullanım verisi yalnızca cihazda ölçülen toplam saniyedir; sunucu aralık ve
 *   üst sınır doğrulaması yapar, uydurma gün kabul etmez.
 * - Yetki (premium) sunucudaki `subscriptions` kaydından okunur.
 * - Hiçbir uç nokta "başarılı" derken gerçekten yazmadığı bir şeyi başarılı saymaz.
 */

import { hashPassword, randomHex, uuid, verifyPassword } from './lib/crypto';
import { signToken, verifyToken, type TokenClaims } from './lib/jwt';
import { dayDiff, isIsoDate, levelFromXp, weekStartOf, weeklyScore, XP_REWARDS } from './lib/xp';
import type { D1Database, Env, UsageRow, UserRow } from './types';

const DAY_SECONDS = 86_400;
const MAX_LOOKBACK_DAYS = 120;

class HttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const json = (data: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  });

const errorResponse = (error: unknown, cors: Record<string, string>): Response => {
  if (error instanceof HttpError) {
    return json({ error: error.code, message: error.message }, error.status, cors);
  }
  const message = error instanceof Error ? error.message : 'Bilinmeyen hata';
  return json({ error: 'internal_error', message }, 500, cors);
};

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('origin') ?? '';
  const allowed = (env.ALLOWED_ORIGINS ?? '*')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  const allowAny = allowed.includes('*');
  const match = allowAny || allowed.includes(origin);
  return {
    'access-control-allow-origin': match ? (allowAny ? '*' : origin) : 'null',
    'access-control-allow-methods': 'GET,POST,DELETE,OPTIONS',
    'access-control-allow-headers': 'authorization,content-type',
    'access-control-max-age': '86400',
    vary: 'origin',
  };
}

async function readJson(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > 64_000) throw new HttpError(413, 'payload_too_large', 'Gövde çok büyük');
  if (!text) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new HttpError(400, 'invalid_body', 'Gövde bir nesne olmalı');
    }
    return parsed as Record<string, unknown>;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, 'invalid_json', 'Gövde geçerli JSON değil');
  }
}

const asString = (value: unknown, field: string, min: number, max: number): string => {
  if (typeof value !== 'string') throw new HttpError(400, 'invalid_field', `${field} metin olmalı`);
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) {
    throw new HttpError(400, 'invalid_field', `${field} ${min}-${max} karakter arasında olmalı`);
  }
  return trimmed;
};

const normalizeEmail = (value: unknown): string => {
  const email = asString(value, 'email', 5, 160).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new HttpError(400, 'invalid_email', 'E-posta biçimi geçersiz');
  }
  return email;
};

const normalizeUsername = (value: unknown): string => {
  const username = asString(value, 'username', 3, 24).toLowerCase();
  if (!/^[a-z0-9._]+$/.test(username)) {
    throw new HttpError(400, 'invalid_username', 'Kullanıcı adı yalnızca a-z, 0-9, nokta ve alt çizgi içerebilir');
  }
  return username;
};

const todayIso = (): string => new Date().toISOString().slice(0, 10);

const tokenTtlSeconds = (env: Env): number => {
  const days = Number(env.TOKEN_TTL_DAYS ?? '30');
  const safeDays = Number.isFinite(days) && days > 0 && days <= 90 ? days : 30;
  return safeDays * DAY_SECONDS;
};

const iterationsOf = (env: Env): number => {
  const value = Number(env.PBKDF2_ITERATIONS ?? '100000');
  return Number.isFinite(value) && value >= 10_000 ? Math.floor(value) : 100_000;
};

async function issueSession(db: D1Database, env: Env, user: UserRow): Promise<{ token: string; expiresAt: string }> {
  const sessionId = uuid();
  const expiresAt = new Date(Date.now() + tokenTtlSeconds(env) * 1000).toISOString();
  await db
    .prepare('INSERT INTO sessions (id, user_id, expires_at, revoked, created_at) VALUES (?, ?, ?, 0, ?)')
    .bind(sessionId, user.id, expiresAt, new Date().toISOString())
    .run();
  const token = await signToken(
    { sub: user.id, sid: sessionId, ver: user.token_version },
    env.AUTH_SECRET,
    tokenTtlSeconds(env),
  );
  return { token, expiresAt };
}

type Authed = { user: UserRow; claims: TokenClaims };

async function requireAuth(request: Request, env: Env): Promise<Authed> {
  const header = request.headers.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) throw new HttpError(401, 'unauthenticated', 'Jeton yok');
  // AUTH_SECRET yoksa istekler sessizce geçmemeli.
  if (!env.AUTH_SECRET) throw new HttpError(500, 'server_misconfigured', 'AUTH_SECRET tanımlı değil');

  const claims = await verifyToken(token, env.AUTH_SECRET);
  if (!claims) throw new HttpError(401, 'invalid_token', 'Jeton geçersiz veya süresi dolmuş');

  const session = await env.DB.prepare(
    'SELECT id, revoked, expires_at FROM sessions WHERE id = ? AND user_id = ?',
  )
    .bind(claims.sid, claims.sub)
    .first<{ id: string; revoked: number; expires_at: string }>();

  if (!session || session.revoked === 1) throw new HttpError(401, 'session_revoked', 'Oturum kapatılmış');
  if (Date.parse(session.expires_at) <= Date.now()) throw new HttpError(401, 'session_expired', 'Oturum süresi doldu');

  const user = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(claims.sub).first<UserRow>();
  if (!user) throw new HttpError(401, 'unknown_user', 'Kullanıcı bulunamadı');
  if (user.token_version !== claims.ver) throw new HttpError(401, 'token_stale', 'Jeton geçersiz kılındı');

  return { user, claims };
}

const publicUser = (user: UserRow) => ({ id: user.id, email: user.email, username: user.username });

async function signup(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  const email = normalizeEmail(body.email);
  const username = normalizeUsername(body.username);
  const password = asString(body.password, 'password', 8, 128);

  if (await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first()) {
    throw new HttpError(409, 'email_taken', 'Bu e-posta zaten kayıtlı');
  }
  if (await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(username).first()) {
    throw new HttpError(409, 'username_taken', 'Bu kullanıcı adı alınmış');
  }

  const { hash, salt, iterations } = await hashPassword(password, iterationsOf(env));
  const id = uuid();
  const now = new Date().toISOString();

  await env.DB.batch([
    env.DB.prepare(
      'INSERT INTO users (id, email, username, password_hash, password_salt, iterations, token_version, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)',
    ).bind(id, email, username, hash, salt, iterations, now),
    env.DB.prepare(
      'INSERT INTO profiles (user_id, display_name, daily_goal_seconds, share_usage_with_friends, updated_at) VALUES (?, ?, 14400, 1, ?)',
    ).bind(id, username, now),
  ]);

  const user = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<UserRow>();
  if (!user) throw new HttpError(500, 'signup_failed', 'Kullanıcı oluşturulamadı');

  const session = await issueSession(env.DB, env, user);
  return json({ user: publicUser(user), ...session }, 201);
}

async function login(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  const email = normalizeEmail(body.email);
  const password = asString(body.password, 'password', 1, 128);

  const user = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first<UserRow>();
  // Kullanıcı yoksa da parola doğrulaması kadar zaman harca (zamanlama sızıntısı).
  if (!user) {
    await hashPassword(password, iterationsOf(env));
    throw new HttpError(401, 'invalid_credentials', 'E-posta veya parola hatalı');
  }

  const ok = await verifyPassword(password, user.password_hash, user.password_salt, user.iterations);
  if (!ok) throw new HttpError(401, 'invalid_credentials', 'E-posta veya parola hatalı');

  const session = await issueSession(env.DB, env, user);
  return json({ user: publicUser(user), ...session });
}

async function logout(request: Request, env: Env): Promise<Response> {
  const { claims } = await requireAuth(request, env);
  await env.DB.prepare('UPDATE sessions SET revoked = 1 WHERE id = ?').bind(claims.sid).run();
  return json({ ok: true });
}

async function me(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const profile = await env.DB.prepare(
    'SELECT display_name, daily_goal_seconds, share_usage_with_friends FROM profiles WHERE user_id = ?',
  )
    .bind(user.id)
    .first<{ display_name: string | null; daily_goal_seconds: number; share_usage_with_friends: number }>();
  return json({ user: publicUser(user), profile: profile ?? null });
}

async function deleteMe(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM xp_ledger WHERE user_id = ?').bind(user.id),
    env.DB.prepare('DELETE FROM daily_usage WHERE user_id = ?').bind(user.id),
    env.DB.prepare('DELETE FROM friendships WHERE requester_id = ? OR receiver_id = ?').bind(user.id, user.id),
    env.DB.prepare('DELETE FROM subscriptions WHERE user_id = ?').bind(user.id),
    env.DB.prepare('DELETE FROM profiles WHERE user_id = ?').bind(user.id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id),
    env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id),
  ]);
  return json({ ok: true });
}

async function syncUsage(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const body = await readJson(request);
  const rawDays = body.days;
  if (!Array.isArray(rawDays) || rawDays.length === 0) {
    throw new HttpError(400, 'no_days', 'En az bir gün gönderilmeli');
  }
  if (rawDays.length > 60) throw new HttpError(400, 'too_many_days', 'Tek istekte en fazla 60 gün');

  const today = todayIso();
  const now = new Date().toISOString();
  const statements = [];
  let accepted = 0;
  let rejected = 0;

  for (const raw of rawDays) {
    if (!raw || typeof raw !== 'object') {
      rejected += 1;
      continue;
    }
    const day = raw as Record<string, unknown>;
    if (!isIsoDate(day.date) || day.date > today) {
      rejected += 1;
      continue;
    }
    const total = Number(day.totalSeconds);
    const goal = Number(day.goalSeconds);
    if (dayDiff(today, day.date) > MAX_LOOKBACK_DAYS) {
      rejected += 1;
      continue;
    }
    if (!Number.isFinite(total) || total < 0 || total > DAY_SECONDS) {
      rejected += 1;
      continue;
    }
    if (!Number.isFinite(goal) || goal < 600 || goal > DAY_SECONDS) {
      rejected += 1;
      continue;
    }
    statements.push(
      env.DB.prepare(
        `INSERT INTO daily_usage (user_id, usage_date, total_seconds, goal_seconds, source, updated_at)
         VALUES (?, ?, ?, ?, 'device', ?)
         ON CONFLICT(user_id, usage_date) DO UPDATE SET
           total_seconds = excluded.total_seconds,
           goal_seconds = excluded.goal_seconds,
           updated_at = excluded.updated_at`,
      ).bind(user.id, day.date, Math.round(total), Math.round(goal), now),
    );
    accepted += 1;
  }

  if (statements.length) await env.DB.batch(statements);
  return json({ saved: accepted, rejected });
}

async function getUsage(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const url = new URL(request.url);
  const from = url.searchParams.get('from') ?? todayIso();
  const to = url.searchParams.get('to') ?? from;
  if (!isIsoDate(from) || !isIsoDate(to) || from > to) {
    throw new HttpError(400, 'invalid_range', 'Tarih aralığı geçersiz');
  }
  const { results } = await env.DB.prepare(
    'SELECT usage_date, total_seconds, goal_seconds FROM daily_usage WHERE user_id = ? AND usage_date BETWEEN ? AND ? ORDER BY usage_date',
  )
    .bind(user.id, from, to)
    .all<UsageRow>();
  return json({ days: results ?? [] });
}

async function totalXp(db: D1Database, userId: string): Promise<number> {
  const row = await db
    .prepare('SELECT COALESCE(SUM(amount), 0) AS total FROM xp_ledger WHERE user_id = ?')
    .bind(userId)
    .first<{ total: number }>();
  return Number(row?.total ?? 0);
}

async function getXp(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const total = await totalXp(env.DB, user.id);
  return json({ total, level: levelFromXp(total) });
}

/**
 * XP talebi: istemci miktar göndermez. Sunucu son 7 günün gerçek kullanımına
 * bakar; hedef tutulan her gün için bir kez XP yazar (unique index tekrarı engeller).
 */
async function claimXp(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const today = todayIso();
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - 6 * DAY_SECONDS * 1000).toISOString().slice(0, 10);

  const { results } = await env.DB.prepare(
    'SELECT usage_date, total_seconds, goal_seconds FROM daily_usage WHERE user_id = ? AND usage_date BETWEEN ? AND ? ORDER BY usage_date',
  )
    .bind(user.id, from, today)
    .all<UsageRow>();

  const rows = results ?? [];
  const statements = [];
  const now = new Date().toISOString();

  for (const day of rows) {
    // Bugünün verisi yarım olabilir; yalnızca tamamlanmış günler değerlendirilir.
    if (day.usage_date === today) continue;
    if (day.total_seconds <= day.goal_seconds) {
      statements.push(
        env.DB.prepare(
          'INSERT OR IGNORE INTO xp_ledger (id, user_id, kind, amount, ref, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        ).bind(uuid(), user.id, 'goal_met', XP_REWARDS.goalMet, day.usage_date, now),
      );
    }
    if (day.total_seconds * 2 <= day.goal_seconds) {
      statements.push(
        env.DB.prepare(
          'INSERT OR IGNORE INTO xp_ledger (id, user_id, kind, amount, ref, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        ).bind(uuid(), user.id, 'half_day', XP_REWARDS.allDayUnderHalf, day.usage_date, now),
      );
    }
  }

  const before = await totalXp(env.DB, user.id);
  if (statements.length) await env.DB.batch(statements);

  const total = await totalXp(env.DB, user.id);
  // Gerçekten yazılan XP: aynı gün için ikinci talep 0 döner, 40 değil.
  return json({ awarded: total - before, total, level: levelFromXp(total) });
}

async function leaderboard(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const url = new URL(request.url);
  const requested = url.searchParams.get('week');
  const weekStart = requested && isIsoDate(requested) ? weekStartOf(requested) : weekStartOf(todayIso());
  const weekEnd = new Date(Date.parse(`${weekStart}T00:00:00Z`) + 7 * DAY_SECONDS * 1000).toISOString().slice(0, 10);

  // Kullanıcı + kabul edilmiş arkadaşlar; gizlilik anahtarı kapalı olanlar listelenmez.
  const { results: members } = await env.DB.prepare(
    `SELECT u.id, u.username, COALESCE(p.display_name, u.username) AS display_name,
            COALESCE(p.share_usage_with_friends, 1) AS share
       FROM users u
       LEFT JOIN profiles p ON p.user_id = u.id
      WHERE u.id = ?
         OR u.id IN (
              SELECT CASE WHEN requester_id = ? THEN receiver_id ELSE requester_id END
                FROM friendships
               WHERE status = 'accepted' AND (requester_id = ? OR receiver_id = ?)
            )`,
  )
    .bind(user.id, user.id, user.id, user.id)
    .all<{ id: string; username: string; display_name: string; share: number }>();

  const visible = (members ?? []).filter((member) => member.id === user.id || member.share === 1);
  const entries = [];

  for (const member of visible) {
    const { results } = await env.DB.prepare(
      'SELECT usage_date, total_seconds, goal_seconds FROM daily_usage WHERE user_id = ? AND usage_date >= ? AND usage_date < ?',
    )
      .bind(member.id, weekStart, weekEnd)
      .all<UsageRow>();
    const days = results ?? [];
    const daysTracked = days.length;
    const daysGoalMet = days.filter((day) => day.total_seconds <= day.goal_seconds).length;
    const { score, parts } = weeklyScore({
      daysTracked,
      daysGoalMet,
      focusMinutes: 0, // sunucuda doğrulanmış odak verisi henüz yok
      tasksDone: 0, // sunucuda doğrulanmış görev verisi henüz yok
      improved: false,
    });
    entries.push({
      userId: member.id,
      username: member.username,
      displayName: member.display_name,
      daysTracked,
      daysGoalMet,
      score,
      parts,
    });
  }

  entries.sort((a, b) => b.score - a.score || a.daysTracked - b.daysTracked || a.username.localeCompare(b.username));
  return json({
    weekStart,
    weekEnd,
    entries: entries.map((entry, index) => ({ ...entry, rank: index + 1 })),
    note: 'Puan: hedef %40, odak %30, görev %20, gelişim %10. Odak ve görev verisi sunucuda doğrulanana kadar 0 sayılır.',
  });
}

async function searchFriends(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const query = new URL(request.url).searchParams.get('q')?.trim().toLowerCase() ?? '';
  if (query.length < 2) return json({ results: [] });

  const { results } = await env.DB.prepare(
    `SELECT u.id, u.username, COALESCE(p.display_name, u.username) AS display_name, p.avatar_url
       FROM users u LEFT JOIN profiles p ON p.user_id = u.id
      WHERE u.id != ? AND (u.username LIKE ? OR COALESCE(p.display_name, '') LIKE ?)
      ORDER BY u.username LIMIT 20`,
  )
    .bind(user.id, `%${query}%`, `%${query}%`)
    .all<{ id: string; username: string; display_name: string; avatar_url: string | null }>();

  return json({
    results: (results ?? []).map((row) => ({
      userId: row.id,
      username: row.username,
      displayName: row.display_name,
      avatarUrl: row.avatar_url,
    })),
  });
}

async function requestFriend(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const body = await readJson(request);
  const username = normalizeUsername(body.username);
  if (username === user.username) throw new HttpError(400, 'self_request', 'Kendine istek gönderemezsin');

  const target = await env.DB.prepare('SELECT id, username FROM users WHERE username = ?')
    .bind(username)
    .first<{ id: string; username: string }>();
  if (!target) throw new HttpError(404, 'user_not_found', 'Kullanıcı bulunamadı');

  const existing = await env.DB.prepare(
    `SELECT status FROM friendships
      WHERE (requester_id = ? AND receiver_id = ?) OR (requester_id = ? AND receiver_id = ?)`,
  )
    .bind(user.id, target.id, target.id, user.id)
    .first<{ status: string }>();
  if (existing) throw new HttpError(409, 'already_exists', 'Bu kullanıcıyla zaten bir istek kaydı var');

  await env.DB.prepare('INSERT INTO friendships (requester_id, receiver_id, status, created_at) VALUES (?, ?, ?, ?)')
    .bind(user.id, target.id, 'pending', new Date().toISOString())
    .run();

  return json({ ok: true, status: 'pending' }, 201);
}

async function listFriendRequests(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const { results } = await env.DB.prepare(
    `SELECT f.requester_id, u.username, COALESCE(p.display_name, u.username) AS display_name, f.created_at
       FROM friendships f
       JOIN users u ON u.id = f.requester_id
       LEFT JOIN profiles p ON p.user_id = u.id
      WHERE f.receiver_id = ? AND f.status = 'pending'
      ORDER BY f.created_at DESC`,
  )
    .bind(user.id)
    .all<{ requester_id: string; username: string; display_name: string; created_at: string }>();

  return json({
    requests: (results ?? []).map((row) => ({
      userId: row.requester_id,
      username: row.username,
      displayName: row.display_name,
      createdAt: row.created_at,
    })),
  });
}

async function acceptFriend(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const body = await readJson(request);
  const username = normalizeUsername(body.username);

  const requester = await env.DB.prepare('SELECT id FROM users WHERE username = ?')
    .bind(username)
    .first<{ id: string }>();
  if (!requester) throw new HttpError(404, 'user_not_found', 'Kullanıcı bulunamadı');

  const updated = await env.DB.prepare(
    "UPDATE friendships SET status = 'accepted' WHERE requester_id = ? AND receiver_id = ? AND status = 'pending'",
  )
    .bind(requester.id, user.id)
    .run();

  const changes = Number((updated as { meta?: { changes?: number } }).meta?.changes ?? 0);
  if (changes === 0) throw new HttpError(404, 'request_not_found', 'Bekleyen istek bulunamadı');
  return json({ ok: true, status: 'accepted' });
}

async function entitlement(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const { results } = await env.DB.prepare(
    'SELECT entitlement, expires_at, active FROM subscriptions WHERE user_id = ?',
  )
    .bind(user.id)
    .all<{ entitlement: string; expires_at: string | null; active: number }>();

  const now = Date.now();
  const live = (results ?? []).filter(
    (row) => row.active === 1 && (!row.expires_at || Date.parse(row.expires_at) > now),
  );
  const pro = live.some((row) => row.entitlement === 'pro' || row.entitlement === 'family');
  return json({
    pro,
    family: live.some((row) => row.entitlement === 'family'),
    expiresAt: live.map((row) => row.expires_at).filter(Boolean).sort().at(-1) ?? null,
    purchaseEnabled: false,
    note: 'Ödeme altyapısı bağlı değil; satın alma kapalı.',
  });
}

async function health(request: Request, env: Env): Promise<Response> {
  let db = 'ok';
  try {
    await env.DB.prepare('SELECT 1').first();
  } catch {
    db = 'error';
  }
  return json({ ok: db === 'ok', db, time: new Date().toISOString() });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const route = `${request.method} ${path}`;

    const withCors = (response: Response): Response => {
      const headers = new Headers(response.headers);
      for (const [key, value] of Object.entries(cors)) headers.set(key, value);
      return new Response(response.body, { status: response.status, headers });
    };

    try {
      switch (route) {
        case 'GET /':
        case 'GET /healthz':
          return withCors(await health(request, env));
        case 'POST /v1/auth/signup':
          return withCors(await signup(request, env));
        case 'POST /v1/auth/login':
          return withCors(await login(request, env));
        case 'POST /v1/auth/logout':
          return withCors(await logout(request, env));
        case 'GET /v1/me':
          return withCors(await me(request, env));
        case 'DELETE /v1/me':
          return withCors(await deleteMe(request, env));
        case 'POST /v1/usage/daily':
          return withCors(await syncUsage(request, env));
        case 'GET /v1/usage/daily':
          return withCors(await getUsage(request, env));
        case 'GET /v1/xp':
          return withCors(await getXp(request, env));
        case 'POST /v1/xp/claim':
          return withCors(await claimXp(request, env));
        case 'GET /v1/leaderboard':
          return withCors(await leaderboard(request, env));
        case 'GET /v1/friends/search':
          return withCors(await searchFriends(request, env));
        case 'POST /v1/friends/request':
          return withCors(await requestFriend(request, env));
        case 'GET /v1/friends/requests':
          return withCors(await listFriendRequests(request, env));
        case 'POST /v1/friends/accept':
          return withCors(await acceptFriend(request, env));
        case 'GET /v1/entitlement':
          return withCors(await entitlement(request, env));
        default:
          return withCors(json({ error: 'not_found', message: `Bilinmeyen uç nokta: ${route}` }, 404));
      }
    } catch (error) {
      return withCors(errorResponse(error, cors));
    }
  },
};

export { HttpError };
