/**
 * Sabit pencereli hız sınırlama.
 *
 * Sayaç D1'de tutulur: `rate_limits(key, window_start, count)`. Anahtar
 * `<ip>:<kova>` biçimindedir; kova yolu ve amacı birlikte taşır. Böylece
 * parola denemeleri ile normal okuma istekleri birbirinin kotasını yemez.
 *
 * Sayaç yalnızca kötüye kullanımı engellemek için vardır; yanıtta kalan hak
 * `X-RateLimit-Remaining` başlığıyla bildirilir.
 */

export type RateRule = {
  /** Pencere uzunluğu (saniye). */
  windowSeconds: number;
  /** Pencere başına izin verilen istek sayısı. */
  limit: number;
};

/** Parola denemeleri: kısa pencere, düşük kota (kaba kuvvet koruması). */
export const LOGIN_RULE: RateRule = { windowSeconds: 60, limit: 10 };
/** E-posta ve parola sıfırlama uçları: kötüye kullanım/spam koruması. */
export const EMAIL_RULE: RateRule = { windowSeconds: 60, limit: 5 };
/** Kayıt, çıkış gibi diğer kimlik işlemleri. */
export const AUTH_RULE: RateRule = { windowSeconds: 60, limit: 30 };
/** Katalog araması Apple'a dış çağrı yapar; daha dar kota. */
export const CATALOG_RULE: RateRule = { windowSeconds: 60, limit: 30 };
/** Genel yazma uçları. */
export const WRITE_RULE: RateRule = { windowSeconds: 60, limit: 120 };
/** Genel okuma uçları. */
export const READ_RULE: RateRule = { windowSeconds: 60, limit: 300 };

/** İsteğin hangi kovaya düştüğünü belirler. */
export function bucketFor(method: string, path: string): string {
  if (path === '/v1/auth/login') return 'login';
  if (path.startsWith('/v1/auth/password/') || path.startsWith('/v1/auth/email/')) return 'email';
  if (path.startsWith('/v1/auth/')) return 'auth';
  if (path === '/v1/apps/lookup') return 'catalog';
  if (method === 'GET' || method === 'HEAD') return 'read';
  return 'write';
}

export function ruleFor(bucket: string): RateRule {
  switch (bucket) {
    case 'login':
      return LOGIN_RULE;
    case 'email':
      return EMAIL_RULE;
    case 'auth':
      return AUTH_RULE;
    case 'catalog':
      return CATALOG_RULE;
    case 'read':
      return READ_RULE;
    default:
      return WRITE_RULE;
  }
}

/** Verilen zamanın pencere başlangıcını saniye cinsinden döndürür. */
export function windowStart(nowMs: number, windowSeconds: number): number {
  const width = Math.max(1, Math.floor(windowSeconds)) * 1000;
  return Math.floor(nowMs / width) * (width / 1000);
}

/** Pencere sonuna kalan saniye. */
export function windowResetSeconds(nowMs: number, windowSeconds: number): number {
  const start = windowStart(nowMs, windowSeconds);
  return Math.max(1, Math.ceil(start + windowSeconds - nowMs / 1000));
}

export type RateDecision = {
  allowed: boolean;
  remaining: number;
  resetSeconds: number;
};

/** Saf karar fonksiyonu: sayaç sonucu ile kotayı karşılaştırır. */
export function decide(count: number, rule: RateRule, nowMs: number): RateDecision {
  const safeCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  return {
    allowed: safeCount <= rule.limit,
    remaining: Math.max(0, rule.limit - safeCount),
    resetSeconds: windowResetSeconds(nowMs, rule.windowSeconds),
  };
}

/** İstemci IP'sini Cloudflare başlıklarından okur. */
export function clientIp(request: Request): string {
  const cf = request.headers.get('cf-connecting-ip');
  if (cf) return cf.trim();
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0]?.trim() || 'unknown';
  return 'unknown';
}

type D1Like = {
  prepare(sql: string): {
    bind(...values: unknown[]): { first<T>(): Promise<T | null>; run(): Promise<unknown> };
  };
};

/**
 * Sayacı bir artırır ve kararı döndürür. D1 hata verirse istek engellenmez
 * (kullanılabilirlik, güvenlikten önce gelir); hata yalnızca loglanır.
 */
export async function consume(
  db: D1Like,
  key: string,
  nowMs: number,
  rule: RateRule,
): Promise<RateDecision> {
  const start = windowStart(nowMs, rule.windowSeconds);
  try {
    const row = await db
      .prepare(
        `INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1)
         ON CONFLICT(key) DO UPDATE SET
           count = CASE WHEN rate_limits.window_start = ?2 THEN rate_limits.count + 1 ELSE 1 END,
           window_start = ?2
         RETURNING count`,
      )
      .bind(key, start)
      .first<{ count: number }>();
    return decide(row?.count ?? 1, rule, nowMs);
  } catch (error) {
    console.error('rate limit sayacı yazılamadı', error);
    return { allowed: true, remaining: rule.limit, resetSeconds: windowResetSeconds(nowMs, rule.windowSeconds) };
  }
}
