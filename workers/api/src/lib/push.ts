/**
 * Sunucudan gönderilen geri çağırma push'ları.
 *
 * Cihazda zamanlanan bildirimler uygulama kapalıyken de çalışır ama kullanıcı
 * uygulamayı silerse ya da yeni cihaza geçerse plan kurulmaz. Bu iş, hesabı
 * olan kullanıcıyı OneSignal `external_id` üzerinden yakalar: tek bir
 * ONESIGNAL_REST_API_KEY yeterlidir, kullanım verisi gönderilmez.
 *
 * Kurallar:
 * - "Son görülme" yeni bir sütun gerektirmez: günlük kullanım kaydının
 *   `updated_at` değeri kullanılır (uygulama açıldıkça tazelenir).
 * - Kullanıcı başına en fazla 48 saatte bir push (`push_log` tablosu).
 * - Metin, kaç gündür görünmediğine göre değişir; suçlayıcı dil yok.
 * - Bildirime dokunma hedefi `data.route` ile verilir; istemci bunu beyaz
 *   listeye karşı doğrular (bkz. src/features/notifications/targets.ts).
 */

import type { Env } from '../types';
import { sendOneSignalPush } from './onesignal';

export type RecallBucket = 'short' | 'medium' | 'long';

export type RecallCopy = { title: string; body: string; route: string };

const COPY: Record<RecallBucket, RecallCopy[]> = {
  short: [
    {
      title: 'Bir gün ara verdin',
      body: 'Serin hâlâ duruyor. Bugün tek bir kontrol yeterli.',
      route: 'home',
    },
    {
      title: 'Küçük bir dönüş',
      body: 'Bir dakikanı ayır, kaldığın yerden devam et.',
      route: 'usage',
    },
  ],
  medium: [
    {
      title: 'Serin risk altında',
      body: 'Bugün uygulamaya bir göz atarsan seri devam eder.',
      route: 'home',
    },
    {
      title: 'Hedefin seni bekliyor',
      body: 'Üç gündür yoksun; hedefini birlikte kontrol edelim.',
      route: 'goal',
    },
  ],
  long: [
    {
      title: 'Seni özledik',
      body: 'Bir haftadır yoktun. Kaldığın yerden devam etmek için tek dokunuş.',
      route: 'reports',
    },
    {
      title: 'Yeni bir başlangıç',
      body: 'Geçen haftanın özeti hazır. Bakalım neler değişmiş?',
      route: 'reports',
    },
  ],
};

/** Kaç gündür görünmediğine göre metin grubu. */
export function recallBucket(daysAway: number): RecallBucket {
  if (daysAway >= 7) return 'long';
  if (daysAway >= 3) return 'medium';
  return 'short';
}

/** Aynı gün içinde tekrar gönderilmesin diye metin sırası güne bağlı. */
export function recallCopy(bucket: RecallBucket, dayIndex: number): RecallCopy {
  const list = COPY[bucket];
  return list[Math.abs(Math.trunc(dayIndex)) % list.length] ?? list[0]!;
}

export type RecallResult = {
  configured: boolean;
  candidates: number;
  sent: number;
  skipped: number;
  failed: number;
};

/**
 * `push_log` tablosu migration beklemeden ilk çalışmada oluşturulur;
 * `CREATE TABLE IF NOT EXISTS` tekrar çağrılabilir.
 */
async function ensurePushLog(env: Env): Promise<void> {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS push_log (
       user_id TEXT PRIMARY KEY,
       last_push_at TEXT NOT NULL
     )`,
  ).run();
}

const LAST_SEEN_SQL =
  "COALESCE((SELECT MAX(d.updated_at) FROM daily_usage d WHERE d.user_id = u.id), u.created_at)";

/**
 * Uygun kullanıcıları gruplayıp OneSignal'a toplu push gönderir.
 * `push_log` güncellenir; böylece 48 saat içinde ikinci push gitmez.
 */
export async function runRecallJob(env: Env, now = new Date()): Promise<RecallResult> {
  const configured = Boolean(env.ONESIGNAL_APP_ID?.trim() && env.ONESIGNAL_REST_API_KEY?.trim());
  if (!configured) {
    return { configured: false, candidates: 0, sent: 0, skipped: 0, failed: 0 };
  }

  await ensurePushLog(env);

  const nowIso = now.toISOString();
  const twoDaysAgo = new Date(now.getTime() - 2 * 86_400_000).toISOString();

  // Son iki gündür görülmemiş, son iki gündür push almamış kullanıcılar.
  const { results } = await env.DB.prepare(
    `SELECT u.id AS id, ${LAST_SEEN_SQL} AS seen_at
       FROM users u
       LEFT JOIN push_log p ON p.user_id = u.id
      WHERE ${LAST_SEEN_SQL} < ?
        AND (p.last_push_at IS NULL OR p.last_push_at < ?)
      ORDER BY seen_at ASC
      LIMIT 500`,
  )
    .bind(twoDaysAgo, twoDaysAgo)
    .all<{ id: string; seen_at: string }>();

  const rows = results ?? [];
  const groups: Record<RecallBucket, string[]> = { short: [], medium: [], long: [] };

  for (const row of rows) {
    const seen = Date.parse(row.seen_at);
    const daysAway = Number.isFinite(seen)
      ? Math.max(2, Math.floor((now.getTime() - seen) / 86_400_000))
      : 2;
    groups[recallBucket(daysAway)].push(row.id);
  }

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  const dayIndex = Math.floor(now.getTime() / 86_400_000);

  for (const bucket of ['short', 'medium', 'long'] as RecallBucket[]) {
    const members = groups[bucket];
    if (members.length === 0) continue;
    const copy = recallCopy(bucket, dayIndex);
    const response = await sendOneSignalPush(env, {
      externalUserIds: members,
      title: copy.title,
      body: copy.body,
      data: { route: copy.route, kind: 'recall', bucket },
    });

    if (response.skipped) {
      skipped += members.length;
      continue;
    }
    if (!response.ok) {
      failed += members.length;
      continue;
    }

    sent += members.length;
    // Tek tek güncellemek yerine tek sorguda işaretle.
    const placeholders = members.map(() => '?').join(', ');
    await env.DB.prepare(
      `INSERT INTO push_log (user_id, last_push_at) SELECT id, ? FROM users WHERE id IN (${placeholders})
       ON CONFLICT (user_id) DO UPDATE SET last_push_at = excluded.last_push_at`,
    )
      .bind(nowIso, ...members)
      .run();
  }

  return { configured: true, candidates: rows.length, sent, skipped, failed };
}

/** Bir kullanıcının son push zamanı (durum ucu için). */
export async function lastPushAt(env: Env, userId: string): Promise<string | null> {
  try {
    const row = await env.DB.prepare('SELECT last_push_at FROM push_log WHERE user_id = ?')
      .bind(userId)
      .first<{ last_push_at: string }>();
    return row?.last_push_at ?? null;
  } catch {
    return null;
  }
}

/** Son görülme zamanı: en yeni günlük kullanım kaydı, yoksa hesap açılışı. */
export async function lastSeenAt(env: Env, userId: string): Promise<string | null> {
  try {
    const row = await env.DB.prepare(
      `SELECT COALESCE((SELECT MAX(updated_at) FROM daily_usage WHERE user_id = ?),
                       (SELECT created_at FROM users WHERE id = ?)) AS seen_at`,
    )
      .bind(userId, userId)
      .first<{ seen_at: string | null }>();
    return row?.seen_at ?? null;
  } catch {
    return null;
  }
}
