/**
 * Bildirime dokununca gidilecek ekranın çözümlenmesi.
 *
 * Hem cihazda zamanlanan yerel bildirimler (`expo-notifications`) hem de
 * OneSignal'dan gelen push'lar aynı `data` biçimini kullanır:
 *
 *   { "route": "usage" }            → /usage
 *   { "url": "dijitalgardiyan://reports?week=2026-W49" }
 *
 * Güvenlik kuralı: metin doğrudan yönlendirme olarak kullanılmaz. Yalnızca
 * aşağıdaki beyaz listede olan ekranlar ve sorgu parametreleri kabul edilir;
 * tanınmayan bir değer geldiğinde hiçbir yere gidilmez (`null`).
 *
 * Bu dosya React Native'e bağlı değildir; testler doğrudan çalıştırır.
 */

export type NotificationTargetKey =
  | 'home'
  | 'usage'
  | 'focus'
  | 'challenges'
  | 'profile'
  | 'notifications'
  | 'reports'
  | 'goal'
  | 'limits'
  | 'premium'
  | 'achievements'
  | 'signin';

/** Anahtar → expo-router yolu. */
export const NOTIFICATION_TARGETS: Record<NotificationTargetKey, string> = {
  home: '/home',
  usage: '/usage',
  focus: '/focus',
  challenges: '/challenges',
  profile: '/profile',
  notifications: '/notifications',
  reports: '/reports',
  goal: '/goal-editor',
  limits: '/limits',
  premium: '/premium',
  achievements: '/achievements',
  signin: '/(auth)/sign-in',
};

/** Ekran başına kabul edilen sorgu parametreleri. */
const ALLOWED_QUERY: Record<NotificationTargetKey, string[]> = {
  home: [],
  usage: ['from', 'to', 'app'],
  focus: ['minutes'],
  challenges: ['id'],
  profile: [],
  notifications: [],
  reports: ['week', 'range'],
  goal: [],
  limits: ['app'],
  premium: ['plan'],
  achievements: ['code'],
  signin: ['next'],
};

/** Yol yazımlarının anahtara indirgenmesi (/(tabs)/home, /tabs/home vb.). */
const PATH_ALIASES: Record<string, NotificationTargetKey> = {
  '/': 'home',
  '/home': 'home',
  '/tabs/home': 'home',
  '/(tabs)/home': 'home',
  '/usage': 'usage',
  '/tabs/usage': 'usage',
  '/(tabs)/usage': 'usage',
  '/focus': 'focus',
  '/tabs/focus': 'focus',
  '/(tabs)/focus': 'focus',
  '/challenges': 'challenges',
  '/tabs/challenges': 'challenges',
  '/(tabs)/challenges': 'challenges',
  '/profile': 'profile',
  '/tabs/profile': 'profile',
  '/(tabs)/profile': 'profile',
  '/notifications': 'notifications',
  '/reports': 'reports',
  '/goal': 'goal',
  '/goal-editor': 'goal',
  '/limits': 'limits',
  '/premium': 'premium',
  '/achievements': 'achievements',
  '/signin': 'signin',
  '/sign-in': 'signin',
  '/(auth)/sign-in': 'signin',
};

const QUERY_VALUE = /^[A-Za-z0-9._~-]{1,40}$/;

function asKey(value: string): NotificationTargetKey | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed in NOTIFICATION_TARGETS) return trimmed as NotificationTargetKey;
  return PATH_ALIASES[trimmed.toLowerCase()] ?? null;
}

/** `dijitalgardiyan://reports?week=...` veya tam URL'den yol + sorgu çıkarır. */
function stripToPath(value: string): string {
  let rest = value.trim();
  const scheme = /^[a-z][a-z0-9+.-]*:\/\//i.exec(rest);
  if (scheme) rest = rest.slice(scheme[0].length);
  // Ana makine adı varsa (example.com/usage) at.
  if (!rest.startsWith('/') && !rest.startsWith('(') && rest.includes('/')) {
    const slash = rest.indexOf('/');
    rest = rest.slice(slash);
  }
  return rest.startsWith('/') || rest.startsWith('(') ? rest : `/${rest}`;
}

/**
 * Bildirim verisinden güvenli bir hedef yol üretir.
 * Tanınmayan veri → `null` (yönlendirme yapılmaz, uygulama açık kalır).
 */
export function resolveNotificationTarget(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;

  const candidates = ['route', 'target', 'screen', 'path', 'url', 'link', 'deeplink'];
  let raw: string | null = null;
  for (const key of candidates) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) {
      raw = value;
      break;
    }
  }
  if (!raw) return null;

  // Şemayı ve ana makineyi at, sorguyu koru.
  const splitAt = raw.indexOf('?');
  const rawPath = splitAt >= 0 ? raw.slice(0, splitAt) : raw;
  const rawQuery = splitAt >= 0 ? raw.slice(splitAt + 1) : '';
  const key = asKey(stripToPath(rawPath));
  if (!key) return null;

  const params = new URLSearchParams(rawQuery ?? '');
  const allowed = ALLOWED_QUERY[key];
  const kept: string[] = [];
  for (const [name, value] of params.entries()) {
    if (!allowed.includes(name)) continue;
    if (!QUERY_VALUE.test(value)) continue;
    kept.push(`${name}=${encodeURIComponent(value)}`);
  }

  const base = NOTIFICATION_TARGETS[key];
  return kept.length > 0 ? `${base}?${kept.join('&')}` : base;
}

/**
 * Haftanın gününe göre bildirimin götüreceği ekran.
 * Pazartesi'den başlayan `weeklyCopy` dizisiyle aynı sırada.
 */
export function weeklyTarget(dayIndex: number): NotificationTargetKey {
  const order: NotificationTargetKey[] = [
    'home',
    'usage',
    'focus',
    'goal',
    'usage',
    'reports',
    'reports',
  ];
  const safe = Math.abs(Math.trunc(dayIndex)) % order.length;
  return order[safe] ?? 'home';
}

export type ReviveSlot = {
  /** Bugünden kaç gün sonra. */
  offsetDays: number;
  hour: number;
  minute: number;
  /** Metin dizisindeki sıra. */
  copyIndex: number;
  /** Aynı gün ikinci hatırlatma mı. */
  second: boolean;
};

const wrapHour = (hour: number): number => ((Math.trunc(hour) % 24) + 24) % 24;

/**
 * Geri çağırma takvimi.
 *
 * normal  : 2, 4, 7, 10. günlerde tek bildirim (eski davranış).
 * frequent: ilk 8 günün her biri, sonra 10, 12, 14, 17, 21, 25, 30, 45 ve 60.
 *           günler; ayrıca 2, 4, 6, 10, 14 ve 21. günlerde dört saat sonra
 *           ikinci bir nazik hatırlatma.
 *
 * Toplam bildirim sayısı normalde 4, sık modda 26'dır; iOS'un 64 bekleyen
 * bildirim sınırının altında kalır.
 */
export function reviveSlots(hour: number, minute: number, frequent: boolean): ReviveSlot[] {
  const h = Math.min(23, Math.max(0, Math.trunc(hour)));
  const m = Math.min(59, Math.max(0, Math.trunc(minute)));

  if (!frequent) {
    return [2, 4, 7, 10].map((offsetDays, index) => ({
      offsetDays,
      hour: h,
      minute: m,
      copyIndex: index,
      second: false,
    }));
  }

  const offsets = [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 17, 21, 25, 30, 45, 60];
  const secondDays = new Set([2, 4, 6, 10, 14, 21]);
  const slots: ReviveSlot[] = [];

  offsets.forEach((offsetDays, index) => {
    slots.push({ offsetDays, hour: h, minute: m, copyIndex: index, second: false });
    if (secondDays.has(offsetDays)) {
      slots.push({
        offsetDays,
        hour: wrapHour(h + 4),
        minute: m,
        copyIndex: index + 1,
        second: true,
      });
    }
  });

  return slots;
}
