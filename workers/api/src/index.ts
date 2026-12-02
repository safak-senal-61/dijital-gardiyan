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
import { ACHIEVEMENTS, unlockedCodes, type AchievementMetrics } from './lib/achievements';
import { challengeScore, rankStandings, validateChallenge } from './lib/challenges';
import { pickBestMatch, upscaleArtwork, type CatalogEntry } from './lib/appCatalog';
import { bucketFor, clientIp, consume, ruleFor } from './lib/rateLimit';
import {
  buildEmailVerificationEmail,
  buildPasswordResetEmail,
  generateSixDigitCode,
  hashAuthCode,
  sendOneSignalEmail,
  sendOneSignalPush,
} from './lib/onesignal';
import { lastPushAt, lastSeenAt, runRecallJob } from './lib/push';
import { completedTaskCount, taskProgress, type TaskMetrics } from './lib/tasks';
import {
  earnedWeeklyGoal,
  isWeekComplete,
  previousWeekStart,
  summarizeWeek,
  type WeeklyDay,
  type WeeklySummary,
} from './lib/weekly';
import {
  checkFocusCompletion,
  FOCUS_MAX_SECONDS,
  FOCUS_MIN_SECONDS,
  focusXp,
  goalStreak,
  isValidFocusDuration,
} from './lib/focus';
import type { D1Database, Env, ExecutionContext, UsageRow, UserRow } from './types';

const DAY_SECONDS = 86_400;
/** Sunucudan geri çağırma push'ları: her gün 15:15 UTC (18:15 İstanbul). */
const RECALL_CRON = '15 15 * * *';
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

const publicUser = (user: UserRow) => ({
  id: user.id,
  email: user.email,
  username: user.username,
  emailVerified: Boolean(user.email_verified_at),
  emailVerifiedAt: user.email_verified_at ?? null,
});

const CODE_TTL_MS = 15 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;

async function createAndSendAuthCode(
  env: Env,
  user: UserRow,
  kind: 'password_reset' | 'email_verify',
): Promise<void> {
  if (!env.AUTH_SECRET) throw new HttpError(500, 'server_misconfigured', 'AUTH_SECRET tanımlı değil');
  const codeId = uuid();
  const code = generateSixDigitCode();
  const codeHash = await hashAuthCode(code, codeId, env.AUTH_SECRET);
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + CODE_TTL_MS).toISOString();

  await env.DB.batch([
    env.DB.prepare('UPDATE auth_codes SET used_at = ? WHERE user_id = ? AND kind = ? AND used_at IS NULL').bind(
      now,
      user.id,
      kind,
    ),
    env.DB.prepare(
      'INSERT INTO auth_codes (id, user_id, kind, code_hash, expires_at, attempts, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)',
    ).bind(codeId, user.id, kind, codeHash, expiresAt, now),
  ]);

  const mail =
    kind === 'password_reset'
      ? buildPasswordResetEmail(code, user.username)
      : buildEmailVerificationEmail(code, user.username);

  const sent = await sendOneSignalEmail(env, { to: user.email, subject: mail.subject, html: mail.html });
  if (!sent.ok) {
    await env.DB.prepare('DELETE FROM auth_codes WHERE id = ?').bind(codeId).run();
    throw new HttpError(
      502,
      'email_delivery_failed',
      sent.skipped
        ? 'E-posta gönderim servisi (OneSignal) yapılandırılmamış'
        : 'E-posta şu anda gönderilemedi, lütfen biraz sonra tekrar dene',
    );
  }
}

async function consumeAuthCode(
  env: Env,
  userId: string,
  kind: 'password_reset' | 'email_verify',
  rawCode: string,
): Promise<string> {
  if (!env.AUTH_SECRET) throw new HttpError(500, 'server_misconfigured', 'AUTH_SECRET tanımlı değil');
  const code = rawCode.trim();
  if (!/^\d{6}$/.test(code)) {
    throw new HttpError(400, 'invalid_code', 'Doğrulama kodu 6 haneli olmalı');
  }

  const row = await env.DB.prepare(
    'SELECT id, code_hash, expires_at, attempts FROM auth_codes WHERE user_id = ? AND kind = ? AND used_at IS NULL ORDER BY created_at DESC LIMIT 1',
  )
    .bind(userId, kind)
    .first<{ id: string; code_hash: string; expires_at: string; attempts: number }>();

  if (!row) throw new HttpError(400, 'code_not_found', 'Geçerli bir kod bulunamadı, lütfen yeni kod iste');
  if (Date.parse(row.expires_at) <= Date.now()) {
    throw new HttpError(400, 'code_expired', 'Kodun süresi doldu, lütfen yeni kod iste');
  }
  if (row.attempts >= MAX_CODE_ATTEMPTS) {
    throw new HttpError(429, 'too_many_attempts', 'Çok fazla hatalı deneme, lütfen yeni kod iste');
  }

  const expectedHash = await hashAuthCode(code, row.id, env.AUTH_SECRET);
  if (expectedHash !== row.code_hash) {
    await env.DB.prepare('UPDATE auth_codes SET attempts = attempts + 1 WHERE id = ?').bind(row.id).run();
    throw new HttpError(400, 'invalid_code', 'Doğrulama kodu hatalı');
  }

  return row.id;
}

async function signup(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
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
  if (env.ONESIGNAL_APP_ID && env.ONESIGNAL_REST_API_KEY) {
    ctx.waitUntil(createAndSendAuthCode(env, user, 'email_verify').catch(() => {}));
  }
  return json({ user: publicUser(user), ...session }, 201);
}

async function forgotPassword(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  const email = normalizeEmail(body.email);
  const user = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first<UserRow>();
  if (user) {
    await createAndSendAuthCode(env, user, 'password_reset');
  }
  return json({
    ok: true,
    message: 'E-posta adresin sistemde kayıtlıysa 6 haneli şifre sıfırlama kodu gönderildi.',
  });
}

async function resetPassword(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  const email = normalizeEmail(body.email);
  const code = asString(body.code, 'code', 6, 12);
  const newPassword = asString(body.newPassword, 'newPassword', 8, 128);

  const user = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first<UserRow>();
  if (!user) throw new HttpError(400, 'invalid_code', 'Doğrulama kodu hatalı veya süresi doldu');

  const codeId = await consumeAuthCode(env, user.id, 'password_reset', code);
  const { hash, salt, iterations } = await hashPassword(newPassword, iterationsOf(env));
  const now = new Date().toISOString();

  await env.DB.batch([
    env.DB.prepare(
      'UPDATE users SET password_hash = ?, password_salt = ?, iterations = ?, token_version = token_version + 1 WHERE id = ?',
    ).bind(hash, salt, iterations, user.id),
    env.DB.prepare('UPDATE auth_codes SET used_at = ? WHERE id = ?').bind(now, codeId),
    env.DB.prepare('UPDATE sessions SET revoked = 1 WHERE user_id = ?').bind(user.id),
  ]);

  return json({ ok: true, message: 'Şifren güncellendi. Yeni şifrenle giriş yapabilirsin.' });
}

async function sendVerificationEmail(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  if (user.email_verified_at) {
    return json({ ok: true, alreadyVerified: true, emailVerifiedAt: user.email_verified_at });
  }
  await createAndSendAuthCode(env, user, 'email_verify');
  return json({ ok: true, message: 'Doğrulama kodu e-posta adresine gönderildi.' });
}

async function verifyEmail(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  if (user.email_verified_at) {
    return json({ ok: true, alreadyVerified: true, emailVerifiedAt: user.email_verified_at });
  }
  const body = await readJson(request);
  const code = asString(body.code, 'code', 6, 12);
  const codeId = await consumeAuthCode(env, user.id, 'email_verify', code);
  const now = new Date().toISOString();

  await env.DB.batch([
    env.DB.prepare('UPDATE users SET email_verified_at = ? WHERE id = ?').bind(now, user.id),
    env.DB.prepare('UPDATE auth_codes SET used_at = ? WHERE id = ?').bind(now, codeId),
  ]);

  return json({ ok: true, emailVerified: true, emailVerifiedAt: now });
}

function requireReportsBucket(env: Env) {
  if (!env.REPORTS_BUCKET) {
    throw new HttpError(503, 'r2_not_configured', 'R2 rapor depolaması Cloudflare Dashboard üzerinden henüz etkinleştirilmedi');
  }
  return env.REPORTS_BUCKET;
}

async function saveReport(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const bucket = requireReportsBucket(env);
  const body = await readJson(request);
  const format = body.format === 'json' ? 'json' : 'html';
  const content = asString(body.content, 'content', 10, 60_000);
  const id = `${new Date().toISOString().slice(0, 10)}_${uuid().slice(0, 8)}`;
  const key = `reports/${user.id}/${id}.${format}`;
  const contentType = format === 'json' ? 'application/json; charset=utf-8' : 'text/html; charset=utf-8';

  await bucket.put(key, content, { httpMetadata: { contentType } });
  return json({ ok: true, id, key, format, url: `/v1/reports/${id}.${format}` }, 201);
}

async function listReports(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const bucket = requireReportsBucket(env);
  const prefix = `reports/${user.id}/`;
  const listed = await bucket.list({ prefix, limit: 30 });
  const items = listed.objects.map((obj) => ({
    name: obj.key.slice(prefix.length),
    size: obj.size,
    uploadedAt: obj.uploaded.toISOString(),
  }));
  return json({ reports: items });
}

async function getReport(request: Request, env: Env, fileName: string): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const bucket = requireReportsBucket(env);
  if (!/^[A-Za-z0-9._-]{4,64}$/.test(fileName)) {
    throw new HttpError(400, 'invalid_report_name', 'Geçersiz rapor dosya adı');
  }
  const object = await bucket.get(`reports/${user.id}/${fileName}`);
  if (!object || !object.body) throw new HttpError(404, 'report_not_found', 'Rapor bulunamadı');
  return new Response(object.body, {
    status: 200,
    headers: {
      'content-type': object.httpMetadata?.contentType ?? 'application/octet-stream',
    },
  });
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
    env.DB.prepare('DELETE FROM user_settings WHERE user_id = ?').bind(user.id),
    env.DB.prepare('DELETE FROM app_usage WHERE user_id = ?').bind(user.id),
    env.DB.prepare('DELETE FROM app_limits WHERE user_id = ?').bind(user.id),
    env.DB.prepare('DELETE FROM focus_sessions WHERE user_id = ?').bind(user.id),
    env.DB.prepare('DELETE FROM user_achievements WHERE user_id = ?').bind(user.id),
    env.DB.prepare('DELETE FROM challenge_participants WHERE user_id = ?').bind(user.id),
    env.DB.prepare('DELETE FROM challenges WHERE creator_id = ?').bind(user.id),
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
/**
 * Haftalık özet: cron görevinin yazdığı satır varsa onu, yoksa canlı hesabı
 * döndürür. Hiçbir sayı istemciden gelmez.
 */
async function weeklySummary(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const url = new URL(request.url);
  const requested = url.searchParams.get('week');
  if (requested && !isIsoDate(requested)) {
    throw new HttpError(400, 'invalid_week', 'Hafta tarihi geçersiz');
  }
  const today = todayIso();
  const weekStart = weekStartOf(requested ?? today);
  const summary = await computeWeeklySummary(env.DB, user.id, weekStart, today);

  const cached = await env.DB.prepare(
    'SELECT week_start, days_tracked, days_goal_met, total_seconds, average_seconds, goal_seconds, score, improved FROM weekly_summaries WHERE user_id = ? AND week_start = ?',
  )
    .bind(user.id, summary.weekStart)
    .first<{ week_start: string }>();

  return json({ summary, complete: isWeekComplete(summary.weekStart, today), sealedByCron: Boolean(cached) });
}

async function computeWeeklySummary(
  db: D1Database,
  userId: string,
  weekStart: string,
  today: string,
): Promise<WeeklySummary> {
  const from = previousWeekStart(weekStart);
  const to = new Date(Date.parse(`${weekStart}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
  const { results } = await db
    .prepare(
      'SELECT usage_date, total_seconds, goal_seconds FROM daily_usage WHERE user_id = ? AND usage_date >= ? AND usage_date < ? ORDER BY usage_date',
    )
    .bind(userId, from, to)
    .all<WeeklyDay>();

  const rows = results ?? [];
  // Gelecekteki günler hesaba katılmaz; hafta sürüyorsa özet kısmi olur.
  const past = rows.filter((day) => day.usage_date <= today);
  const summary = summarizeWeek(past, weekStart, past);
  return summary;
}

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

/** Bir kullanıcının pencere içindeki doğrulanmış görev metrikleri. */
async function taskMetrics(
  db: D1Database,
  userId: string,
  fromIso: string,
  toIso: string,
  windowDays: number,
): Promise<TaskMetrics & { daysTracked: number; daysGoalMet: number }> {
  const days = await db
    .prepare('SELECT usage_date, total_seconds, goal_seconds FROM daily_usage WHERE user_id = ? AND usage_date >= ? AND usage_date < ?')
    .bind(userId, fromIso, toIso)
    .all<UsageRow>();
  const rows = days.results ?? [];

  const focus = await db
    .prepare(
      "SELECT COALESCE(SUM(actual_seconds), 0) AS seconds, COALESCE(MAX(actual_seconds), 0) AS longest FROM focus_sessions WHERE user_id = ? AND status = 'completed' AND started_at >= ? AND started_at < ?",
    )
    .bind(userId, `${fromIso}T00:00:00.000Z`, `${toIso}T00:00:00.000Z`)
    .first<{ seconds: number; longest: number }>();

  const metrics: TaskMetrics = {
    focusMinutes: Math.floor(Number(focus?.seconds ?? 0) / 60),
    longestSessionMinutes: Math.floor(Number(focus?.longest ?? 0) / 60),
    goalDays: rows.filter((day) => day.total_seconds <= day.goal_seconds).length,
    trackedDays: rows.length,
    windowDays,
  };
  return { ...metrics, daysTracked: rows.length, daysGoalMet: metrics.goalDays };
}

/** Bu haftanın görevleri: ilerleme ve tamamlanma sunucudaki veriden gelir. */
async function listTasks(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const weekStart = weekStartOf(todayIso());
  const weekEnd = new Date(Date.parse(`${weekStart}T00:00:00Z`) + 7 * DAY_SECONDS * 1000).toISOString().slice(0, 10);
  const metrics = await taskMetrics(env.DB, user.id, weekStart, weekEnd, 7);
  return json({
    weekStart,
    weekEnd,
    tasks: taskProgress(metrics),
    completed: completedTaskCount(metrics),
    metrics: {
      focusMinutes: metrics.focusMinutes,
      longestSessionMinutes: metrics.longestSessionMinutes,
      goalDays: metrics.goalDays,
      trackedDays: metrics.trackedDays,
    },
    note: 'Görevler cihazdan gelen beyana göre değil, sunucudaki tamamlanmış odak oturumları ve hedef günlerinden değerlendirilir.',
  });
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
    const metrics = await taskMetrics(env.DB, member.id, weekStart, weekEnd, 7);
    const { daysTracked, daysGoalMet, focusMinutes } = metrics;

    const { score, parts } = weeklyScore({
      daysTracked,
      daysGoalMet,
      focusMinutes, // tamamlanmış odak oturumlarından, sunucuda doğrulanır
      tasksDone: completedTaskCount(metrics), // görevler de sunucudaki veriden
      improved: false,
    });
    entries.push({
      userId: member.id,
      username: member.username,
      displayName: member.display_name,
      daysTracked,
      daysGoalMet,
      focusMinutes,
      score,
      parts,
    });
  }

  entries.sort((a, b) => b.score - a.score || a.daysTracked - b.daysTracked || a.username.localeCompare(b.username));
  return json({
    weekStart,
    weekEnd,
    entries: entries.map((entry, index) => ({ ...entry, rank: index + 1 })),
    note: 'Puan: hedef %40, odak %30, görev %20, gelişim %10. Odak ve görev verisi sunucudaki tamamlanmış oturumlar ile hedef günlerinden hesaplanır.',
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

/** Kabul edilmiş arkadaşlıklar; iki yön de tek listede döner. */
async function listFriends(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const { results } = await env.DB.prepare(
    `SELECT u.id AS user_id, u.username,
            COALESCE(p.display_name, u.username) AS display_name,
            f.created_at
       FROM friendships f
       JOIN users u ON u.id = CASE WHEN f.requester_id = ? THEN f.receiver_id ELSE f.requester_id END
       LEFT JOIN profiles p ON p.user_id = u.id
      WHERE (f.requester_id = ? OR f.receiver_id = ?) AND f.status = 'accepted'
      ORDER BY f.created_at DESC`,
  )
    .bind(user.id, user.id, user.id)
    .all<{ user_id: string; username: string; display_name: string; created_at: string }>();

  return json({
    friends: (results ?? []).map((row) => ({
      userId: row.user_id,
      username: row.username,
      displayName: row.display_name,
      since: row.created_at,
    })),
  });
}

/** Arkadaşlığı siler (her iki yön). Kurucu/kabul eden ayrımı yapılmaz. */
async function removeFriend(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const url = new URL(request.url);
  const username = normalizeUsername(url.searchParams.get('username') ?? '');
  if (!username) throw new HttpError(400, 'invalid_username', 'Kullanıcı adı gerekli');

  const target = await env.DB.prepare('SELECT id FROM users WHERE username = ?')
    .bind(username)
    .first<{ id: string }>();
  if (!target) throw new HttpError(404, 'not_found', 'Kullanıcı bulunamadı');

  const result = await env.DB.prepare(
    `DELETE FROM friendships
      WHERE (requester_id = ? AND receiver_id = ?) OR (requester_id = ? AND receiver_id = ?)`,
  )
    .bind(user.id, target.id, target.id, user.id)
    .run();

  return json({ ok: true, deleted: result.meta.changes ?? 0 });
}

/** Kullanıcının kendi verisinin tamamı (JSON). Başka kullanıcı verisi yok. */
async function exportMyData(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const [profile, usage, appUsage, limits, focus, xp, achievements, challenges] = await Promise.all([
    env.DB.prepare(
      `SELECT u.username, p.display_name, p.daily_goal_seconds, p.share_usage_with_friends, u.created_at
         FROM users u LEFT JOIN profiles p ON p.user_id = u.id WHERE u.id = ?`,
    )
      .bind(user.id)
      .first<Record<string, unknown>>(),
    env.DB.prepare('SELECT usage_date, total_seconds, goal_seconds FROM daily_usage WHERE user_id = ? ORDER BY usage_date')
      .bind(user.id)
      .all(),
    env.DB.prepare('SELECT usage_date, app_identifier, app_display_name, duration_seconds FROM app_usage WHERE user_id = ? ORDER BY usage_date')
      .bind(user.id)
      .all(),
    env.DB.prepare('SELECT app_identifier, app_display_name, daily_limit_seconds, schedule, enabled FROM app_limits WHERE user_id = ?')
      .bind(user.id)
      .all(),
    env.DB.prepare('SELECT id, planned_seconds, actual_seconds, started_at, completed_at, status, xp_awarded FROM focus_sessions WHERE user_id = ? ORDER BY started_at DESC')
      .bind(user.id)
      .all(),
    env.DB.prepare('SELECT kind, amount, ref, created_at FROM xp_ledger WHERE user_id = ? ORDER BY created_at DESC')
      .bind(user.id)
      .all(),
    env.DB.prepare('SELECT code, unlocked_at FROM user_achievements WHERE user_id = ? ORDER BY unlocked_at DESC')
      .bind(user.id)
      .all(),
    env.DB.prepare(
      `SELECT c.id, c.title, c.start_date, c.end_date, cp.joined_at
         FROM challenge_participants cp JOIN challenges c ON c.id = cp.challenge_id
        WHERE cp.user_id = ? ORDER BY cp.joined_at DESC`,
    )
      .bind(user.id)
      .all(),
  ]);

  return json({
    exportedAt: new Date().toISOString(),
    account: { id: user.id, email: user.email, username: user.username },
    profile: profile ?? null,
    dailyUsage: usage.results ?? [],
    appUsage: appUsage.results ?? [],
    limits: limits.results ?? [],
    focusSessions: focus.results ?? [],
    xpLedger: xp.results ?? [],
    achievements: achievements.results ?? [],
    challenges: challenges.results ?? [],
    note: 'Bu dosya yalnızca size ait verileri içerir; arkadaşlarınızın bilgileri yer almaz.',
  });
}

/** Uygulama adı → gerçek ad + logo. Kaynak: Apple iTunes Search API. */
const CATALOG_TTL_MS = 30 * 24 * 60 * 60 * 1000;

async function lookupApp(request: Request, env: Env): Promise<Response> {
  await requireAuth(request, env);
  const url = new URL(request.url);
  const query = (url.searchParams.get('q') ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
  const packageId = (url.searchParams.get('package') ?? '').trim().slice(0, 120);
  if (query.length < 2) throw new HttpError(400, 'invalid_query', 'En az 2 karakterlik bir ad gerekli');

  const cacheKey = `${packageId || '-'}:${query.toLocaleLowerCase('tr-TR')}`;
  const cached = await env.DB.prepare('SELECT payload, fetched_at FROM app_catalog_cache WHERE cache_key = ?')
    .bind(cacheKey)
    .first<{ payload: string; fetched_at: string }>();
  const fresh = cached ? Date.now() - Date.parse(cached.fetched_at) < CATALOG_TTL_MS : false;
  if (cached && fresh) {
    return json({ ...(JSON.parse(cached.payload) as Record<string, unknown>), cached: true });
  }

  const endpoint = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=software&limit=8&country=tr`;
  let payload: { results?: unknown[] } | null = null;
  try {
    const response = await fetch(endpoint, {
      headers: {
        accept: 'application/json',
        'user-agent': 'DijitalGardiyan/1.0 (+https://github.com/safak-senal-61/dijital-gardiyan)',
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) throw new Error(`katalog yanıtı ${response.status}`);
    payload = (await response.json()) as { results?: unknown[] };
  } catch (error) {
    if (cached) return json({ ...(JSON.parse(cached.payload) as Record<string, unknown>), cached: true, stale: true });
    const detail = error instanceof Error ? error.message : 'bilinmeyen hata';
    return json({ error: 'catalog_unavailable', message: 'Uygulama kataloğuna ulaşılamadı', detail }, 502);
  }

  const raw = Array.isArray(payload.results) ? payload.results.slice(0, 8) : [];
  const entries: (CatalogEntry & { score?: number })[] = raw.map((item) => {
    const row = item as Record<string, unknown>;
    return {
      name: typeof row.trackName === 'string' ? row.trackName : '',
      bundleId: typeof row.bundleId === 'string' ? row.bundleId : null,
      artworkUrl: upscaleArtwork(typeof row.artworkUrl512 === 'string' ? row.artworkUrl512 : typeof row.artworkUrl100 === 'string' ? row.artworkUrl100 : null),
      seller: typeof row.sellerName === 'string' ? row.sellerName : null,
      genre: typeof row.primaryGenreName === 'string' ? row.primaryGenreName : null,
      storeUrl: typeof row.trackViewUrl === 'string' ? row.trackViewUrl : null,
    };
  }).filter((entry) => entry.name.length > 0);

  const best = pickBestMatch(entries, query, packageId || undefined);
  const body = {
    query,
    match: best ? { ...entries[best.index], score: best.score } : null,
    results: entries,
    source: 'itunes',
    note: 'Ad ve logo Apple uygulama kataloğundan gelir; eşleşme skoru düşükse istemci kendi çizimini kullanır.',
  };

  await env.DB.prepare(
    `INSERT INTO app_catalog_cache (cache_key, payload, fetched_at) VALUES (?, ?, ?)
     ON CONFLICT(cache_key) DO UPDATE SET payload = excluded.payload, fetched_at = excluded.fetched_at`,
  )
    .bind(cacheKey, JSON.stringify(body), new Date().toISOString())
    .run();

  return json(body);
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

/* ------------------------------------------------------------------ */
/* Ayarlar                                                            */
/* ------------------------------------------------------------------ */

type SettingsRow = {
  daily_goal_seconds: number;
  language: string;
  theme: string;
  notifications: string;
  privacy: string;
  updated_at: string;
};

const DEFAULT_SETTINGS = { dailyGoalSeconds: 14_400, language: 'tr', theme: 'dark' } as const;
const LANGUAGES = ['tr', 'en'];
const THEMES = ['dark', 'light', 'system'];

const parseStoredJson = (raw: string | null | undefined): Record<string, unknown> => {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

/** Bildirim/gizlilik nesnesi: yalnızca boolean değerler, en fazla 20 anahtar. */
const normalizePrefs = (raw: unknown, field: string): string => {
  if (raw === undefined) return '{}';
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new HttpError(400, 'invalid_field', `${field} bir nesne olmalı`);
  }
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length > 20) throw new HttpError(400, 'invalid_field', `${field} en fazla 20 anahtar içerebilir`);
  const clean: Record<string, boolean> = {};
  for (const [key, value] of entries) {
    if (!/^[a-z][a-z0-9_]{0,30}$/.test(key)) throw new HttpError(400, 'invalid_field', `${field}.${key} geçersiz anahtar`);
    if (typeof value !== 'boolean') throw new HttpError(400, 'invalid_field', `${field}.${key} boolean olmalı`);
    clean[key] = value;
  }
  return JSON.stringify(clean);
};

/* ------------------------------------------------------------------ */
/* Push bildirimleri                                                  */
/* ------------------------------------------------------------------ */

async function pushStatus(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const [seenAt, pushedAt] = await Promise.all([lastSeenAt(env, user.id), lastPushAt(env, user.id)]);
  return json({
    configured: Boolean(env.ONESIGNAL_APP_ID?.trim() && env.ONESIGNAL_REST_API_KEY?.trim()),
    appIdSet: Boolean(env.ONESIGNAL_APP_ID?.trim()),
    restKeySet: Boolean(env.ONESIGNAL_REST_API_KEY?.trim()),
    lastSeenAt: seenAt,
    lastPushAt: pushedAt,
    dailyRecallHourUtc: 15,
  });
}

/** Kendine test push'u gönderir; kurulumun çalıştığını doğrular. */
async function pushTest(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const configured = Boolean(env.ONESIGNAL_APP_ID?.trim() && env.ONESIGNAL_REST_API_KEY?.trim());
  if (!configured) {
    return json(
      {
        ok: false,
        configured: false,
        message: 'ONESIGNAL_APP_ID veya ONESIGNAL_REST_API_KEY tanımlı değil.',
      },
      503,
    );
  }

  const result = await sendOneSignalPush(env, {
    externalUserIds: [user.id],
    title: 'Test bildirimi',
    body: 'Bildirimler çalışıyor. Dokununca Bildirimler ekranı açılır.',
    data: { route: 'notifications', kind: 'test' },
  });

  return json(
    { ok: result.ok, configured: true, status: result.status ?? null },
    result.ok ? 200 : 502,
  );
}

async function getSettings(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const row = await env.DB.prepare(
    'SELECT daily_goal_seconds, language, theme, notifications, privacy, updated_at FROM user_settings WHERE user_id = ?',
  )
    .bind(user.id)
    .first<SettingsRow>();

  if (!row) {
    return json({ settings: { ...DEFAULT_SETTINGS, notifications: {}, privacy: {}, updatedAt: null }, stored: false });
  }
  return json({
    settings: {
      dailyGoalSeconds: row.daily_goal_seconds,
      language: row.language,
      theme: row.theme,
      notifications: parseStoredJson(row.notifications),
      privacy: parseStoredJson(row.privacy),
      updatedAt: row.updated_at,
    },
    stored: true,
  });
}

async function updateSettings(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const body = await readJson(request);
  const current = await env.DB.prepare(
    'SELECT daily_goal_seconds, language, theme, notifications, privacy, updated_at FROM user_settings WHERE user_id = ?',
  )
    .bind(user.id)
    .first<SettingsRow>();

  const goal = body.dailyGoalSeconds === undefined ? (current?.daily_goal_seconds ?? DEFAULT_SETTINGS.dailyGoalSeconds) : Number(body.dailyGoalSeconds);
  if (!Number.isFinite(goal) || goal < 600 || goal > DAY_SECONDS) {
    throw new HttpError(400, 'invalid_goal', 'Günlük hedef 10 dakika ile 24 saat arasında olmalı');
  }
  const language = body.language === undefined ? (current?.language ?? DEFAULT_SETTINGS.language) : String(body.language);
  if (!LANGUAGES.includes(language)) throw new HttpError(400, 'invalid_language', 'Dil tr veya en olmalı');
  const theme = body.theme === undefined ? (current?.theme ?? DEFAULT_SETTINGS.theme) : String(body.theme);
  if (!THEMES.includes(theme)) throw new HttpError(400, 'invalid_theme', 'Tema dark, light veya system olmalı');

  const notifications = body.notifications === undefined ? (current?.notifications ?? '{}') : normalizePrefs(body.notifications, 'notifications');
  const privacy = body.privacy === undefined ? (current?.privacy ?? '{}') : normalizePrefs(body.privacy, 'privacy');
  const now = new Date().toISOString();

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO user_settings (user_id, daily_goal_seconds, language, theme, notifications, privacy, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         daily_goal_seconds = excluded.daily_goal_seconds,
         language = excluded.language,
         theme = excluded.theme,
         notifications = excluded.notifications,
         privacy = excluded.privacy,
         updated_at = excluded.updated_at`,
    ).bind(user.id, Math.round(goal), language, theme, notifications, privacy, now),
    // Profildeki hedef de aynı kaynaktan güncellenir; iki yerde ayrışma olmaz.
    env.DB.prepare(
      `INSERT INTO profiles (user_id, daily_goal_seconds, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET daily_goal_seconds = excluded.daily_goal_seconds, updated_at = excluded.updated_at`,
    ).bind(user.id, Math.round(goal), now),
  ]);

  return json({
    settings: {
      dailyGoalSeconds: Math.round(goal),
      language,
      theme,
      notifications: parseStoredJson(notifications),
      privacy: parseStoredJson(privacy),
      updatedAt: now,
    },
    stored: true,
  });
}

/* ------------------------------------------------------------------ */
/* Uygulama bazlı kullanım                                            */
/* ------------------------------------------------------------------ */

type AppUsageRow = {
  usage_date: string;
  app_identifier: string;
  app_display_name: string;
  duration_seconds: number;
};

async function syncAppUsage(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const body = await readJson(request);
  const rawDays = body.days;
  if (!Array.isArray(rawDays) || rawDays.length === 0) throw new HttpError(400, 'no_days', 'En az bir gün gönderilmeli');
  if (rawDays.length > 14) throw new HttpError(400, 'too_many_days', 'Tek istekte en fazla 14 gün');

  const today = todayIso();
  const now = new Date().toISOString();
  const statements = [];
  let saved = 0;
  let rejected = 0;

  for (const raw of rawDays) {
    if (!raw || typeof raw !== 'object') {
      rejected += 1;
      continue;
    }
    const day = raw as Record<string, unknown>;
    if (!isIsoDate(day.date) || day.date > today || dayDiff(today, day.date) > MAX_LOOKBACK_DAYS) {
      rejected += 1;
      continue;
    }
    const apps = day.apps;
    if (!Array.isArray(apps)) {
      rejected += 1;
      continue;
    }
    if (apps.length > 100) {
      rejected += 1;
      continue;
    }
    let dayTotal = 0;
    const dayStatements = [];
    let dayInvalid = false;

    for (const rawApp of apps) {
      if (!rawApp || typeof rawApp !== 'object') {
        dayInvalid = true;
        break;
      }
      const app = rawApp as Record<string, unknown>;
      const identifier = typeof app.id === 'string' ? app.id.trim() : '';
      const name = typeof app.name === 'string' ? app.name.trim() : '';
      const seconds = Number(app.seconds);
      if (identifier.length < 1 || identifier.length > 120) {
        dayInvalid = true;
        break;
      }
      if (name.length < 1 || name.length > 80) {
        dayInvalid = true;
        break;
      }
      if (!Number.isFinite(seconds) || seconds < 0 || seconds > DAY_SECONDS) {
        dayInvalid = true;
        break;
      }
      dayTotal += Math.round(seconds);
      if (dayTotal > DAY_SECONDS) {
        dayInvalid = true;
        break;
      }
      dayStatements.push(
        env.DB.prepare(
          `INSERT INTO app_usage (user_id, usage_date, app_identifier, app_display_name, duration_seconds, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, usage_date, app_identifier) DO UPDATE SET
             app_display_name = excluded.app_display_name,
             duration_seconds = excluded.duration_seconds,
             updated_at = excluded.updated_at`,
        ).bind(user.id, day.date, identifier, name, Math.round(seconds), now),
      );
    }

    if (dayInvalid) {
      rejected += 1;
      continue;
    }
    statements.push(...dayStatements);
    saved += 1;
  }

  if (statements.length) await env.DB.batch(statements);
  return json({ saved, rejected, apps: statements.length });
}

async function getAppUsage(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const url = new URL(request.url);
  const from = url.searchParams.get('from') ?? todayIso();
  const to = url.searchParams.get('to') ?? from;
  if (!isIsoDate(from) || !isIsoDate(to) || from > to) throw new HttpError(400, 'invalid_range', 'Tarih aralığı geçersiz');
  if (dayDiff(to, from) > MAX_LOOKBACK_DAYS) throw new HttpError(400, 'range_too_wide', 'Aralık en fazla 120 gün olabilir');

  const { results } = await env.DB.prepare(
    `SELECT usage_date, app_identifier, app_display_name, duration_seconds
       FROM app_usage WHERE user_id = ? AND usage_date BETWEEN ? AND ?
      ORDER BY usage_date, duration_seconds DESC`,
  )
    .bind(user.id, from, to)
    .all<AppUsageRow>();

  const byDate = new Map<string, { id: string; name: string; seconds: number }[]>();
  for (const row of results ?? []) {
    const list = byDate.get(row.usage_date) ?? [];
    list.push({ id: row.app_identifier, name: row.app_display_name, seconds: row.duration_seconds });
    byDate.set(row.usage_date, list);
  }
  return json({
    days: [...byDate.entries()].map(([date, apps]) => ({
      date,
      apps,
      totalSeconds: apps.reduce((sum, app) => sum + app.seconds, 0),
    })),
  });
}

/* ------------------------------------------------------------------ */
/* Uygulama limitleri                                                 */
/* ------------------------------------------------------------------ */

const normalizeSchedule = (raw: unknown): string => {
  if (raw === undefined || raw === null) return '{}';
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new HttpError(400, 'invalid_schedule', 'Zamanlama nesne olmalı');
  const input = raw as Record<string, unknown>;
  const out: { days?: number[]; start?: string; end?: string } = {};
  if (input.days !== undefined) {
    if (!Array.isArray(input.days) || input.days.length > 7) {
      throw new HttpError(400, 'invalid_schedule', 'days 0-6 arasında en fazla 7 değer içermeli');
    }
    const days = input.days.map((value) => Number(value));
    if (days.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) {
      throw new HttpError(400, 'invalid_schedule', 'days değerleri 0-6 arasında tam sayı olmalı');
    }
    out.days = [...new Set(days)].sort((a, b) => a - b);
  }
  for (const key of ['start', 'end'] as const) {
    if (input[key] !== undefined) {
      const value = String(input[key]);
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new HttpError(400, 'invalid_schedule', `${key} SS:DD biçiminde olmalı`);
      out[key] = value;
    }
  }
  return JSON.stringify(out);
};

async function listLimits(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const { results } = await env.DB.prepare(
    'SELECT id, app_identifier, app_display_name, daily_limit_seconds, schedule, enabled, updated_at FROM app_limits WHERE user_id = ? ORDER BY app_display_name',
  )
    .bind(user.id)
    .all<{
      id: string;
      app_identifier: string;
      app_display_name: string;
      daily_limit_seconds: number;
      schedule: string;
      enabled: number;
      updated_at: string;
    }>();

  return json({
    limits: (results ?? []).map((row) => ({
      id: row.id,
      appIdentifier: row.app_identifier,
      appDisplayName: row.app_display_name,
      dailyLimitSeconds: row.daily_limit_seconds,
      schedule: parseStoredJson(row.schedule),
      enabled: row.enabled === 1,
      updatedAt: row.updated_at,
    })),
  });
}

async function upsertLimits(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const body = await readJson(request);
  if (!Array.isArray(body.limits) || body.limits.length === 0) {
    throw new HttpError(400, 'no_limits', 'En az bir limit gönderilmeli');
  }
  if (body.limits.length > 100) throw new HttpError(400, 'too_many_limits', 'Tek istekte en fazla 100 limit');

  const now = new Date().toISOString();
  const statements = [];
  let saved = 0;

  for (const raw of body.limits) {
    if (!raw || typeof raw !== 'object') continue;
    const limit = raw as Record<string, unknown>;
    const identifier = typeof limit.appIdentifier === 'string' ? limit.appIdentifier.trim() : '';
    if (identifier.length < 1 || identifier.length > 120) {
      throw new HttpError(400, 'invalid_app', 'appIdentifier 1-120 karakter olmalı');
    }
    const name = (typeof limit.appDisplayName === 'string' ? limit.appDisplayName.trim() : identifier).slice(0, 80);
    const seconds = Number(limit.dailyLimitSeconds);
    if (!Number.isFinite(seconds) || seconds < 60 || seconds > DAY_SECONDS) {
      throw new HttpError(400, 'invalid_limit', 'Günlük limit 1 dakika ile 24 saat arasında olmalı');
    }
    const enabled = limit.enabled === undefined ? true : limit.enabled === true;
    const schedule = normalizeSchedule(limit.schedule);
    statements.push(
      env.DB.prepare(
        `INSERT INTO app_limits (id, user_id, app_identifier, app_display_name, daily_limit_seconds, schedule, enabled, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, app_identifier) DO UPDATE SET
           app_display_name = excluded.app_display_name,
           daily_limit_seconds = excluded.daily_limit_seconds,
           schedule = excluded.schedule,
           enabled = excluded.enabled,
           updated_at = excluded.updated_at`,
      ).bind(uuid(), user.id, identifier, name, Math.round(seconds), schedule, enabled ? 1 : 0, now, now),
    );
    saved += 1;
  }

  if (statements.length) await env.DB.batch(statements);
  return json({ saved });
}

async function deleteLimit(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const app = new URL(request.url).searchParams.get('app')?.trim() ?? '';
  if (!app) throw new HttpError(400, 'missing_app', 'app parametresi gerekli');
  const result = await env.DB.prepare('DELETE FROM app_limits WHERE user_id = ? AND app_identifier = ?')
    .bind(user.id, app)
    .run();
  if (!result.meta.changes) throw new HttpError(404, 'limit_not_found', 'Bu uygulama için limit yok');
  return json({ ok: true, deleted: result.meta.changes });
}

/* ------------------------------------------------------------------ */
/* Başarımlar                                                         */
/* ------------------------------------------------------------------ */

async function achievementMetrics(db: D1Database, userId: string): Promise<AchievementMetrics> {
  const goalCount = await db
    .prepare('SELECT COUNT(*) AS c FROM daily_usage WHERE user_id = ? AND total_seconds <= goal_seconds')
    .bind(userId)
    .first<{ c: number }>();

  const { results: recent } = await db
    .prepare(
      'SELECT usage_date AS date, total_seconds AS totalSeconds, goal_seconds AS goalSeconds FROM daily_usage WHERE user_id = ? ORDER BY usage_date DESC LIMIT 60',
    )
    .bind(userId)
    .all<{ date: string; totalSeconds: number; goalSeconds: number }>();

  const focus = await db
    .prepare(
      "SELECT COUNT(*) AS sessions, COALESCE(SUM(actual_seconds), 0) AS seconds FROM focus_sessions WHERE user_id = ? AND status = 'completed'",
    )
    .bind(userId)
    .first<{ sessions: number; seconds: number }>();

  return {
    goalDays: Number(goalCount?.c ?? 0),
    streak: goalStreak(recent ?? []),
    focusSessions: Number(focus?.sessions ?? 0),
    focusMinutes: Math.floor(Number(focus?.seconds ?? 0) / 60),
  };
}

/** Açılması gereken başarımları yazar; yeni açılanların kodlarını döner. */
async function syncAchievements(db: D1Database, userId: string): Promise<string[]> {
  const metrics = await achievementMetrics(db, userId);
  const codes = unlockedCodes(metrics);
  if (!codes.length) return [];

  const existing = await db.prepare('SELECT code FROM user_achievements WHERE user_id = ?').bind(userId).all<{ code: string }>();
  const owned = new Set((existing.results ?? []).map((row) => row.code));
  const fresh = codes.filter((code) => !owned.has(code));
  if (!fresh.length) return [];

  const now = new Date().toISOString();
  await db.batch(
    fresh.map((code) =>
      db.prepare('INSERT OR IGNORE INTO user_achievements (user_id, code, unlocked_at) VALUES (?, ?, ?)').bind(userId, code, now),
    ),
  );
  return fresh;
}

async function listAchievements(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const metrics = await achievementMetrics(env.DB, user.id);
  const { results } = await env.DB.prepare('SELECT code, unlocked_at FROM user_achievements WHERE user_id = ?')
    .bind(user.id)
    .all<{ code: string; unlocked_at: string }>();
  const unlockedAt = new Map((results ?? []).map((row) => [row.code, row.unlocked_at]));

  return json({
    metrics,
    achievements: ACHIEVEMENTS.map((achievement) => {
      const value = achievement.progress(metrics);
      return {
        code: achievement.code,
        title: achievement.title,
        description: achievement.description,
        icon: achievement.icon,
        target: achievement.target,
        progress: Math.min(value, achievement.target),
        unlockedAt: unlockedAt.get(achievement.code) ?? null,
      };
    }),
    unlockedCount: [...unlockedAt.keys()].length,
  });
}

/* ------------------------------------------------------------------ */
/* Odak oturumları                                                    */
/* ------------------------------------------------------------------ */

type FocusRow = {
  id: string;
  planned_seconds: number;
  actual_seconds: number;
  started_at: string;
  completed_at: string | null;
  status: string;
  xp_awarded: number;
};

const focusDto = (row: FocusRow) => ({
  id: row.id,
  plannedSeconds: row.planned_seconds,
  actualSeconds: row.actual_seconds,
  startedAt: row.started_at,
  completedAt: row.completed_at,
  status: row.status,
  xpAwarded: row.xp_awarded,
});

async function startFocus(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const body = await readJson(request);
  const planned = body.plannedSeconds;
  if (!isValidFocusDuration(planned)) {
    throw new HttpError(400, 'invalid_duration', `Planlanan süre ${FOCUS_MIN_SECONDS}-${FOCUS_MAX_SECONDS} saniye arasında olmalı`);
  }

  const now = new Date();
  const nowIso = now.toISOString();
  // 12 saatten uzun süre "çalışıyor" kalan oturumlar iptal edilir.
  const staleBefore = new Date(now.getTime() - 12 * 60 * 60 * 1000).toISOString();
  await env.DB.prepare("UPDATE focus_sessions SET status = 'cancelled' WHERE user_id = ? AND status = 'running' AND started_at < ?")
    .bind(user.id, staleBefore)
    .run();

  const id = uuid();
  await env.DB.prepare(
    "INSERT INTO focus_sessions (id, user_id, planned_seconds, actual_seconds, started_at, completed_at, status, xp_awarded, created_at) VALUES (?, ?, ?, 0, ?, NULL, 'running', 0, ?)",
  )
    .bind(id, user.id, Math.round(planned), nowIso, nowIso)
    .run();

  return json({ session: { id, plannedSeconds: Math.round(planned), startedAt: nowIso, status: 'running', actualSeconds: 0, xpAwarded: 0 } }, 201);
}

async function completeFocus(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const body = await readJson(request);
  const sessionId = asString(body.sessionId, 'sessionId', 8, 80);
  const actual = Number(body.actualSeconds);

  const row = await env.DB.prepare(
    'SELECT id, planned_seconds, actual_seconds, started_at, completed_at, status, xp_awarded FROM focus_sessions WHERE id = ? AND user_id = ?',
  )
    .bind(sessionId, user.id)
    .first<FocusRow>();
  if (!row) throw new HttpError(404, 'session_not_found', 'Odak oturumu bulunamadı');
  if (row.status !== 'running') throw new HttpError(409, 'session_finished', 'Oturum zaten kapanmış');

  const check = checkFocusCompletion(row.started_at, row.planned_seconds, actual, Date.now());
  if (!check.ok) throw new HttpError(400, check.reason, check.message);

  const xp = focusXp(row.planned_seconds, actual);
  const now = new Date().toISOString();
  const before = await totalXp(env.DB, user.id);

  const statements = [
    env.DB.prepare(
      "UPDATE focus_sessions SET actual_seconds = ?, completed_at = ?, status = 'completed', xp_awarded = ? WHERE id = ? AND user_id = ? AND status = 'running'",
    ).bind(Math.round(actual), now, xp, sessionId, user.id),
  ];
  if (xp > 0) {
    // ref = oturum kimliği; aynı oturum ikinci kez XP yazamaz.
    statements.push(
      env.DB.prepare(
        'INSERT OR IGNORE INTO xp_ledger (id, user_id, kind, amount, ref, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(uuid(), user.id, 'focus', xp, sessionId, now),
    );
  }
  await env.DB.batch(statements);

  const fresh = await syncAchievements(env.DB, user.id);
  const total = await totalXp(env.DB, user.id);

  return json({
    session: {
      id: sessionId,
      plannedSeconds: row.planned_seconds,
      actualSeconds: Math.round(actual),
      startedAt: row.started_at,
      completedAt: now,
      status: 'completed',
      xpAwarded: xp,
    },
    awarded: total - before,
    total,
    level: levelFromXp(total),
    unlocked: fresh,
  });
}

async function cancelFocus(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const body = await readJson(request);
  const sessionId = asString(body.sessionId, 'sessionId', 8, 80);
  const result = await env.DB.prepare(
    "UPDATE focus_sessions SET status = 'cancelled', completed_at = ? WHERE id = ? AND user_id = ? AND status = 'running'",
  )
    .bind(new Date().toISOString(), sessionId, user.id)
    .run();
  if (!result.meta.changes) throw new HttpError(409, 'session_not_running', 'İptal edilecek açık oturum yok');
  return json({ ok: true });
}

async function listFocus(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const url = new URL(request.url);
  const requested = url.searchParams.get('week');
  const weekStart = requested && isIsoDate(requested) ? weekStartOf(requested) : weekStartOf(todayIso());
  const weekEnd = new Date(Date.parse(`${weekStart}T00:00:00Z`) + 7 * DAY_SECONDS * 1000).toISOString().slice(0, 10);

  const { results } = await env.DB.prepare(
    'SELECT id, planned_seconds, actual_seconds, started_at, completed_at, status, xp_awarded FROM focus_sessions WHERE user_id = ? AND started_at >= ? AND started_at < ? ORDER BY started_at DESC',
  )
    .bind(user.id, `${weekStart}T00:00:00.000Z`, `${weekEnd}T00:00:00.000Z`)
    .all<FocusRow>();

  const sessions = results ?? [];
  const completed = sessions.filter((session) => session.status === 'completed');
  const minutes = Math.floor(completed.reduce((sum, session) => sum + session.actual_seconds, 0) / 60);
  const xp = completed.reduce((sum, session) => sum + session.xp_awarded, 0);

  return json({
    weekStart,
    weekEnd,
    sessions: sessions.map(focusDto),
    summary: { sessions: completed.length, minutes, xp, cancelled: sessions.filter((s) => s.status === 'cancelled').length },
  });
}

/* ------------------------------------------------------------------ */
/* Yarışmalar                                                         */
/* ------------------------------------------------------------------ */

type ChallengeRow = {
  id: string;
  creator_id: string;
  title: string;
  description: string;
  challenge_type: string;
  start_date: string;
  end_date: string;
  status: string;
  created_at: string;
};

const nextDay = (dateIso: string): string =>
  new Date(Date.parse(`${dateIso}T00:00:00Z`) + DAY_SECONDS * 1000).toISOString().slice(0, 10);

async function createChallenge(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const body = await readJson(request);
  const title = asString(body.title, 'title', 3, 80);
  const description = body.description === undefined ? '' : asString(body.description, 'description', 0, 500);
  const startDate = asString(body.startDate, 'startDate', 10, 10);
  const endDate = asString(body.endDate, 'endDate', 10, 10);
  const type = body.type === undefined ? 'discipline' : String(body.type);
  if (!['discipline', 'focus', 'custom'].includes(type)) throw new HttpError(400, 'invalid_type', 'Tür discipline, focus veya custom olmalı');

  const validation = validateChallenge({ title, description, startDate, endDate }, todayIso());
  if (!validation.ok) throw new HttpError(400, validation.reason, validation.message);

  const id = uuid();
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare(
      'INSERT INTO challenges (id, creator_id, title, description, challenge_type, start_date, end_date, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).bind(id, user.id, title, description, type, startDate, endDate, 'active', now),
    env.DB.prepare('INSERT INTO challenge_participants (challenge_id, user_id, joined_at) VALUES (?, ?, ?)').bind(
      id,
      user.id,
      now,
    ),
  ]);

  return json(
    {
      challenge: { id, title, description, type, startDate, endDate, status: 'active', creatorId: user.id, createdAt: now },
    },
    201,
  );
}

async function listChallenges(request: Request, env: Env): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const { results } = await env.DB.prepare(
    `SELECT c.id, c.creator_id, c.title, c.description, c.challenge_type, c.start_date, c.end_date, c.status, c.created_at,
            (SELECT COUNT(*) FROM challenge_participants p WHERE p.challenge_id = c.id) AS participants,
            (SELECT COUNT(*) FROM challenge_participants p WHERE p.challenge_id = c.id AND p.user_id = ?) AS joined
       FROM challenges c
      WHERE c.creator_id = ? OR EXISTS (SELECT 1 FROM challenge_participants p WHERE p.challenge_id = c.id AND p.user_id = ?)
      ORDER BY c.end_date DESC, c.created_at DESC`,
  )
    .bind(user.id, user.id, user.id)
    .all<ChallengeRow & { participants: number; joined: number }>();

  const today = todayIso();
  return json({
    challenges: (results ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      description: row.description,
      type: row.challenge_type,
      startDate: row.start_date,
      endDate: row.end_date,
      status: dayDiff(row.end_date, today) < 0 ? 'finished' : row.start_date > today ? 'upcoming' : row.status,
      creatorId: row.creator_id,
      participants: Number(row.participants),
      joined: Number(row.joined) > 0,
    })),
  });
}

async function challengeStandings(
  db: D1Database,
  challenge: Pick<ChallengeRow, 'id' | 'start_date' | 'end_date'>,
): Promise<ReturnType<typeof rankStandings>> {
  const endExclusive = nextDay(challenge.end_date);
  const { results } = await db
    .prepare(
      `SELECT u.id AS userId, u.username AS username, COALESCE(pr.display_name, u.username) AS displayName
         FROM challenge_participants p
         JOIN users u ON u.id = p.user_id
         LEFT JOIN profiles pr ON pr.user_id = u.id
        WHERE p.challenge_id = ?`,
    )
    .bind(challenge.id)
    .all<{ userId: string; username: string; displayName: string }>();

  const entries = [];
  const spanDays = Math.max(1, dayDiff(endExclusive, challenge.start_date));

  for (const participant of results ?? []) {
    const metrics = await taskMetrics(db, participant.userId, challenge.start_date, endExclusive, spanDays);
    const { daysTracked, daysGoalMet, focusMinutes } = metrics;
    const { score } = challengeScore({
      daysTracked,
      daysGoalMet,
      focusMinutes,
      tasksDone: completedTaskCount(metrics),
    });

    entries.push({
      userId: participant.userId,
      username: participant.username,
      displayName: participant.displayName,
      score,
      daysTracked,
      daysGoalMet,
      focusMinutes,
    });
  }
  return rankStandings(entries);
}

async function challengeDetail(request: Request, env: Env, challengeId: string): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const row = await env.DB.prepare(
    'SELECT id, creator_id, title, description, challenge_type, start_date, end_date, status, created_at FROM challenges WHERE id = ?',
  )
    .bind(challengeId)
    .first<ChallengeRow>();
  if (!row) throw new HttpError(404, 'challenge_not_found', 'Yarışma bulunamadı');

  const isMember = await env.DB.prepare('SELECT 1 AS ok FROM challenge_participants WHERE challenge_id = ? AND user_id = ?')
    .bind(challengeId, user.id)
    .first<{ ok: number }>();
  const member = Boolean(isMember) || row.creator_id === user.id;

  // Katılımcı olmayan kullanıcı yalnızca özet görür (gizlilik).
  if (!member) {
    return json({
      challenge: { id: row.id, title: row.title, description: row.description, type: row.challenge_type, startDate: row.start_date, endDate: row.end_date, creatorId: row.creator_id },
      joined: false,
      standings: [],
      note: 'Sıralamayı görmek için yarışmaya katılman gerekir.',
    });
  }

  const standings = await challengeStandings(env.DB, row);
  return json({
    challenge: {
      id: row.id,
      title: row.title,
      description: row.description,
      type: row.challenge_type,
      startDate: row.start_date,
      endDate: row.end_date,
      creatorId: row.creator_id,
      status: dayDiff(row.end_date, todayIso()) < 0 ? 'finished' : row.status,
    },
    joined: true,
    standings,
    me: standings.find((entry) => entry.userId === user.id) ?? null,
    note: 'Puan: hedef %50, odak %30, görev %20. Tüm veriler sunucuda doğrulanır.',
  });
}

async function joinChallenge(request: Request, env: Env, challengeId: string): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const row = await env.DB.prepare('SELECT end_date FROM challenges WHERE id = ?').bind(challengeId).first<{ end_date: string }>();
  if (!row) throw new HttpError(404, 'challenge_not_found', 'Yarışma bulunamadı');
  if (dayDiff(row.end_date, todayIso()) < 0) throw new HttpError(409, 'challenge_finished', 'Yarışma sona ermiş');

  const result = await env.DB.prepare(
    'INSERT OR IGNORE INTO challenge_participants (challenge_id, user_id, joined_at) VALUES (?, ?, ?)',
  )
    .bind(challengeId, user.id, new Date().toISOString())
    .run();
  return json({ ok: true, joined: true, alreadyMember: !result.meta.changes });
}

async function leaveChallenge(request: Request, env: Env, challengeId: string): Promise<Response> {
  const { user } = await requireAuth(request, env);
  const row = await env.DB.prepare('SELECT creator_id FROM challenges WHERE id = ?').bind(challengeId).first<{ creator_id: string }>();
  if (!row) throw new HttpError(404, 'challenge_not_found', 'Yarışma bulunamadı');
  if (row.creator_id === user.id) throw new HttpError(409, 'creator_cannot_leave', 'Yarışmayı oluşturan kişi ayrılamaz');
  const result = await env.DB.prepare('DELETE FROM challenge_participants WHERE challenge_id = ? AND user_id = ?')
    .bind(challengeId, user.id)
    .run();
  if (!result.meta.changes) throw new HttpError(404, 'not_participant', 'Bu yarışmaya katılmamışsın');
  return json({ ok: true });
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
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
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
      // Hız sınırlama: kötüye kullanımı engeller, yanıtta kalan kotayı bildirir.
      if (path !== '/' && path !== '/healthz') {
        const bucket = bucketFor(request.method, path);
        const decision = await consume(env.DB, `${clientIp(request)}:${bucket}`, Date.now(), ruleFor(bucket));
        if (!decision.allowed) {
          const limited = json(
            { error: 'rate_limited', message: 'Çok fazla istek gönderildi, biraz sonra tekrar deneyin' },
            429,
          );
          limited.headers.set('retry-after', String(decision.resetSeconds));
          limited.headers.set('x-ratelimit-remaining', '0');
          return withCors(limited);
        }
      }

      // Yol parametreli uçlar: /v1/reports/{fileName}
      const reportMatch = path.match(/^\/v1\/reports\/([A-Za-z0-9._-]{4,64})$/);
      if (reportMatch) {
        const fileName = reportMatch[1] ?? '';
        if (request.method === 'GET') return withCors(await getReport(request, env, fileName));
        return withCors(json({ error: 'not_found', message: `Bilinmeyen uç nokta: ${route}` }, 404));
      }

      // Yol parametreli uçlar: /v1/challenges/{id} ve /v1/challenges/{id}/join|leave
      const challengeMatch = path.match(/^\/v1\/challenges\/([A-Za-z0-9_-]{8,64})(?:\/(join|leave))?$/);
      if (challengeMatch) {
        const id = challengeMatch[1] ?? '';
        const action = challengeMatch[2];
        if (request.method === 'GET' && !action) return withCors(await challengeDetail(request, env, id));
        if (request.method === 'POST' && action === 'join') return withCors(await joinChallenge(request, env, id));
        if (request.method === 'POST' && action === 'leave') return withCors(await leaveChallenge(request, env, id));
        return withCors(json({ error: 'not_found', message: `Bilinmeyen uç nokta: ${route}` }, 404));
      }

      switch (route) {
        case 'GET /':
        case 'GET /healthz':
          return withCors(await health(request, env));
        case 'POST /v1/auth/signup':
          return withCors(await signup(request, env, ctx));
        case 'POST /v1/auth/login':
          return withCors(await login(request, env));
        case 'POST /v1/auth/logout':
          return withCors(await logout(request, env));
        case 'POST /v1/auth/password/forgot':
          return withCors(await forgotPassword(request, env));
        case 'POST /v1/auth/password/reset':
          return withCors(await resetPassword(request, env));
        case 'POST /v1/auth/email/send':
          return withCors(await sendVerificationEmail(request, env));
        case 'POST /v1/auth/email/verify':
          return withCors(await verifyEmail(request, env));
        case 'POST /v1/reports':
          return withCors(await saveReport(request, env));
        case 'GET /v1/reports':
          return withCors(await listReports(request, env));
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
        case 'GET /v1/friends':
          return withCors(await listFriends(request, env));
        case 'DELETE /v1/friends':
          return withCors(await removeFriend(request, env));
        case 'GET /v1/me/export':
          return withCors(await exportMyData(request, env));
        case 'GET /v1/apps/lookup':
          return withCors(await lookupApp(request, env));
        case 'GET /v1/push/status':
          return withCors(await pushStatus(request, env));
        case 'POST /v1/push/test':
          return withCors(await pushTest(request, env));
        case 'GET /v1/entitlement':
          return withCors(await entitlement(request, env));
        case 'GET /v1/settings':
          return withCors(await getSettings(request, env));
        case 'POST /v1/settings':
          return withCors(await updateSettings(request, env));
        case 'POST /v1/usage/apps':
          return withCors(await syncAppUsage(request, env));
        case 'GET /v1/usage/apps':
          return withCors(await getAppUsage(request, env));
        case 'GET /v1/limits':
          return withCors(await listLimits(request, env));
        case 'POST /v1/limits':
          return withCors(await upsertLimits(request, env));
        case 'DELETE /v1/limits':
          return withCors(await deleteLimit(request, env));
        case 'GET /v1/focus':
          return withCors(await listFocus(request, env));
        case 'POST /v1/focus/start':
          return withCors(await startFocus(request, env));
        case 'POST /v1/focus/complete':
          return withCors(await completeFocus(request, env));
        case 'POST /v1/focus/cancel':
          return withCors(await cancelFocus(request, env));
        case 'GET /v1/tasks':
          return withCors(await listTasks(request, env));
        case 'GET /v1/summary/weekly':
          return withCors(await weeklySummary(request, env));
        case 'GET /v1/achievements':
          return withCors(await listAchievements(request, env));
        case 'GET /v1/challenges':
          return withCors(await listChallenges(request, env));
        case 'POST /v1/challenges':
          return withCors(await createChallenge(request, env));
        default:
          return withCors(json({ error: 'not_found', message: `Bilinmeyen uç nokta: ${route}` }, 404));
      }
    } catch (error) {
      return withCors(errorResponse(error, cors));
    }
  },

  /**
   * Cron: her pazartesi 06:00 UTC'de geçen haftanın özetini yazar ve hak
   * edilen haftalık XP'yi verir. Aynı hafta ikinci kez işlenirse XP
   * `xp_ledger` üzerindeki benzersiz indeks sayesinde tekrar yazılmaz.
   */
  async scheduled(_controller: unknown, env: Env, ctx: ExecutionContext): Promise<void> {
    const cron = (_controller as { cron?: string } | null)?.cron ?? '';
    if (cron === RECALL_CRON) {
      ctx.waitUntil(runRecallJob(env));
      return;
    }
    const today = todayIso();
    const weekStart = previousWeekStart(weekStartOf(today));
    ctx.waitUntil(runWeeklyJob(env, weekStart, today));
  },
};

/** Tüm kullanıcılar için haftalık özet + XP; cron ve testler aynı yolu kullanır. */
export async function runWeeklyJob(env: Env, weekStart: string, today: string): Promise<{ users: number; summaries: number; xpAwards: number }> {
  const { results } = await env.DB.prepare('SELECT id FROM users').all<{ id: string }>();
  const users = results ?? [];
  let summaries = 0;
  let xpAwards = 0;
  const now = new Date().toISOString();

  for (const user of users) {
    const summary = await computeWeeklySummary(env.DB, user.id, weekStart, today);
    if (summary.daysTracked === 0) continue;

    await env.DB.prepare(
      `INSERT INTO weekly_summaries (user_id, week_start, days_tracked, days_goal_met, total_seconds, average_seconds, goal_seconds, score, improved, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (user_id, week_start) DO UPDATE SET
         days_tracked = excluded.days_tracked,
         days_goal_met = excluded.days_goal_met,
         total_seconds = excluded.total_seconds,
         average_seconds = excluded.average_seconds,
         goal_seconds = excluded.goal_seconds,
         score = excluded.score,
         improved = excluded.improved,
         updated_at = excluded.updated_at`,
    )
      .bind(
        user.id,
        summary.weekStart,
        summary.daysTracked,
        summary.daysGoalMet,
        summary.totalSeconds,
        summary.averageSeconds,
        summary.goalSeconds,
        summary.score,
        summary.improved ? 1 : 0,
        now,
        now,
      )
      .run();
    summaries += 1;

    if (earnedWeeklyGoal(summary)) {
      const inserted = await env.DB.prepare(
        'INSERT OR IGNORE INTO xp_ledger (id, user_id, kind, amount, ref, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
        .bind(uuid(), user.id, 'week_goal', XP_REWARDS.weekGoal, summary.weekStart, now)
        .run();
      if ((inserted.meta?.changes ?? 0) > 0) xpAwards += 1;
    }
  }

  return { users: users.length, summaries, xpAwards };
}

export { HttpError };
