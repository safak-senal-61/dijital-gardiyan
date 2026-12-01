/**
 * Çevrimdışı yedekleme kuyruğu.
 *
 * Bulut yedeği başarısız olduğunda (ağ yok, sunucu 5xx, oturum süresi dolmuş)
 * gün kaybolmaz; cihazda kuyruğa alınır ve uygun olduğunda yeniden denenir.
 * Kuyruk yalnızca cihazda ölçülmüş gerçek veriyi taşır, demo veri asla girmez.
 *
 * Kurallar:
 * - Aynı gün için tek kayıt: yeni yükleme eskisini ezer (en güncel ölçüm kazanır).
 * - Her başarısız denemede bekleme süresi iki katına çıkar, 30 dakikada durur.
 * - 6 denemeden sonra kayıt düşer; sessizce sonsuza kadar biriktirilmez.
 */

export type QueueKind = 'daily' | 'apps';

export type QueueItem = {
  /** `<tür>:<gün>` — tekilliği sağlar. */
  key: string;
  kind: QueueKind;
  /** Sunucuya gönderilecek gövde (gün satırı veya uygulama listesi). */
  payload: unknown;
  attempts: number;
  /** Bu zamandan önce denenmez (epoch ms). */
  nextAttemptAt: number;
};

export type QueueState = {
  version: 1;
  items: QueueItem[];
};

export const QUEUE_KEY = 'gardiyan-sync-queue-v1';
export const MAX_ATTEMPTS = 6;
export const MAX_ITEMS = 60;
export const BASE_BACKOFF_MS = 30_000;
export const MAX_BACKOFF_MS = 30 * 60_000;

export const emptyQueue = (): QueueState => ({ version: 1, items: [] });

/** `daily:2026-12-01` / `apps:2026-12-01` */
export function itemKey(kind: QueueKind, date: string): string {
  return `${kind}:${date}`;
}

/** n. denemeden sonra beklenecek süre; 30 sn'den başlar, 30 dk'da durur. */
export function backoffMs(attempts: number): number {
  const safe = Math.max(0, Math.floor(Number.isFinite(attempts) ? attempts : 0));
  return Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** safe);
}

/**
 * Kuyruğa kayıt ekler. Aynı anahtar varsa yükü günceller, deneme sayacını
 * sıfırlar (kullanıcı yeni veri ürettiği için hemen denenmeli). Boyut sınırı
 * aşılırsa en eski kayıtlar düşer.
 */
export function enqueue(state: QueueState, incoming: readonly Omit<QueueItem, 'attempts' | 'nextAttemptAt'>[], now: number): QueueState {
  const byKey = new Map<string, QueueItem>();
  for (const item of state.items) byKey.set(item.key, item);
  for (const item of incoming) {
    byKey.set(item.key, { ...item, attempts: 0, nextAttemptAt: now });
  }
  const items = [...byKey.values()].sort((a, b) => a.nextAttemptAt - b.nextAttemptAt);
  return { version: 1, items: items.slice(-MAX_ITEMS) };
}

/** Şu an denenebilecek kayıtlar. */
export function dueItems(state: QueueState, now: number, limit = 10): QueueItem[] {
  return state.items.filter((item) => item.nextAttemptAt <= now).slice(0, Math.max(1, limit));
}

/**
 * Bir denemenin sonucunu uygular: başarılıysa kayıt düşer, başarısızsa
 * bekleme süresi uzar. Deneme sınırı aşılırsa kayıt atılır ve `dropped: true`
 * döner (çağıran taraf kullanıcıya haber verebilir).
 */
export function afterAttempt(
  state: QueueState,
  key: string,
  ok: boolean,
  now: number,
): { state: QueueState; dropped: boolean } {
  const item = state.items.find((entry) => entry.key === key);
  if (!item) return { state, dropped: false };
  if (ok) {
    return { state: { version: 1, items: state.items.filter((entry) => entry.key !== key) }, dropped: false };
  }
  const attempts = item.attempts + 1;
  if (attempts >= MAX_ATTEMPTS) {
    return { state: { version: 1, items: state.items.filter((entry) => entry.key !== key) }, dropped: true };
  }
  const updated: QueueItem = { ...item, attempts, nextAttemptAt: now + backoffMs(attempts) };
  return {
    state: { version: 1, items: state.items.map((entry) => (entry.key === key ? updated : entry)) },
    dropped: false,
  };
}

export function pendingCount(state: QueueState, now: number): number {
  return state.items.filter((item) => item.nextAttemptAt <= now).length;
}

/** Bozuk/eski biçimli kaydı güvenle boş kuyruğa çevirir. */
export function parseQueue(raw: string | null): QueueState {
  if (!raw) return emptyQueue();
  try {
    const parsed = JSON.parse(raw) as Partial<QueueState>;
    if (!parsed || !Array.isArray(parsed.items)) return emptyQueue();
    const items = parsed.items.filter(
      (item): item is QueueItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.key === 'string' &&
        (item.kind === 'daily' || item.kind === 'apps') &&
        Number.isFinite(item.attempts) &&
        Number.isFinite(item.nextAttemptAt),
    );
    return { version: 1, items: items.slice(-MAX_ITEMS) };
  } catch {
    return emptyQueue();
  }
}
