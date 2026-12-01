/**
 * Uygulama kimliği (görsel) çözümleme.
 *
 * İki kaynak sırayla kullanılır:
 * 1. Cihazın verdiği gerçek simge (`AppUsageEntry.iconUri`). Android'de
 *    PackageManager'dan gelir; iOS üçüncü taraf uygulama simgesi vermez.
 * 2. Simge yoksa: tanınmış uygulamalar için sade, elle çizilmiş marka işareti;
 *    tanınmayanlar için uygulama adından türetilen baş harf rozeti.
 *
 * Hiçbir görsel ağdan indirilmez ve hiçbir uygulama "uydurulmaz": liste her
 * zaman cihazın gerçekten ölçtüğü uygulamalardan gelir.
 */

import type { PastelTone } from '@/design-system/theme';

export type AppGlyph =
  | 'whatsapp'
  | 'youtube'
  | 'tiktok'
  | 'instagram'
  | 'x'
  | 'spotify'
  | 'netflix'
  | 'telegram'
  | 'messenger'
  | 'chrome'
  | 'pinterest'
  | 'linkedin'
  | 'amazon'
  | 'bag'
  | 'cutlery'
  | 'video'
  | 'drive'
  | 'play'
  | 'appstore'
  | 'dropbox'
  | 'discord'
  | 'facebook'
  | 'mail'
  | 'pin'
  | 'ghost'
  | 'game'
  | 'reddit'
  | 'twitch'
  | 'chat';

type Brand = { glyph: AppGlyph; tone: PastelTone; keywords: string[] };

/** Anahtar kelimeler kimlik ve görünen ad üzerinde birlikte aranır. */
const BRANDS: Brand[] = [
  { glyph: 'whatsapp', tone: 'mint', keywords: ['whatsapp', 'wa business'] },
  { glyph: 'youtube', tone: 'blush', keywords: ['youtube', 'youtube music'] },
  { glyph: 'tiktok', tone: 'sky', keywords: ['tiktok', 'musically', 'douyin'] },
  { glyph: 'instagram', tone: 'peach', keywords: ['instagram'] },
  { glyph: 'x', tone: 'plain', keywords: ['twitter', 'com.twitter', ' x '] },
  { glyph: 'spotify', tone: 'mint', keywords: ['spotify'] },
  { glyph: 'netflix', tone: 'blush', keywords: ['netflix'] },
  { glyph: 'telegram', tone: 'sky', keywords: ['telegram'] },
  { glyph: 'messenger', tone: 'lavender', keywords: ['messenger', 'orca'] },
  { glyph: 'chrome', tone: 'butter', keywords: ['chrome', 'browser', 'firefox', 'safari', 'edge'] },
  { glyph: 'pinterest', tone: 'blush', keywords: ['pinterest'] },
  { glyph: 'linkedin', tone: 'sky', keywords: ['linkedin'] },
  { glyph: 'amazon', tone: 'butter', keywords: ['amazon', 'prime video'] },
  { glyph: 'bag', tone: 'peach', keywords: ['trendyol', 'hepsiburada', 'n11', 'amazon shopping', 'shein', 'zara'] },
  { glyph: 'cutlery', tone: 'butter', keywords: ['yemeksepeti', 'getir', 'migros', 'glovo'] },
  { glyph: 'video', tone: 'lavender', keywords: ['zoom', 'meet', 'teams', 'skype'] },
  { glyph: 'drive', tone: 'mint', keywords: ['drive', 'dropbox', 'onedrive', 'icloud'] },
  { glyph: 'play', tone: 'sky', keywords: ['vending', 'play store', 'com.android.vending'] },
  { glyph: 'appstore', tone: 'sky', keywords: ['app store', 'appstore'] },
  { glyph: 'dropbox', tone: 'sky', keywords: ['dropbox'] },
  { glyph: 'discord', tone: 'lavender', keywords: ['discord'] },
  { glyph: 'twitch', tone: 'lavender', keywords: ['twitch'] },
  { glyph: 'reddit', tone: 'peach', keywords: ['reddit'] },
  { glyph: 'facebook', tone: 'sky', keywords: ['facebook', 'katana'] },
  { glyph: 'mail', tone: 'butter', keywords: ['gmail', 'mail', 'outlook', 'yandex'] },
  { glyph: 'pin', tone: 'mint', keywords: ['maps', 'yandex navigator', 'navi'] },
  { glyph: 'ghost', tone: 'butter', keywords: ['snapchat'] },
  { glyph: 'game', tone: 'lavender', keywords: ['game', 'pubg', 'roblox', 'minecraft', 'clash', 'candy crush'] },
];

export type AppMark = {
  /** Tanınan marka işareti; yoksa null (baş harf rozeti çizilir). */
  glyph: AppGlyph | null;
  tone: PastelTone;
  /** Baş harf rozeti için 1-2 harf. */
  initials: string;
  /** React listelerinde kararlı anahtar. */
  key: string;
};

const TONES: PastelTone[] = ['lavender', 'mint', 'butter', 'blush', 'sky', 'peach'];

function hash(value: string): number {
  let h = 0;
  for (let i = 0; i < value.length; i += 1) h = (h * 31 + value.charCodeAt(i)) % 1_000_003;
  return h;
}

export function initialsOf(displayName: string): string {
  const words = displayName
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) {
    const single = words[0] ?? '';
    return single.slice(0, 2).toLocaleUpperCase('tr-TR');
  }
  return `${(words[0] ?? '').charAt(0)}${(words[1] ?? '').charAt(0)}`.toLocaleUpperCase('tr-TR');
}

/** Bir uygulama için görsel kimlik: marka işareti ya da baş harf + tutarlı renk. */
export function markFor(app: { appIdentifier: string; displayName: string }): AppMark {
  const haystack = ` ${app.appIdentifier.toLowerCase()} ${app.displayName.toLowerCase()} `;
  const brand = BRANDS.find((candidate) => candidate.keywords.some((keyword) => haystack.includes(keyword)));
  const tone = brand?.tone ?? (TONES[hash(app.appIdentifier || app.displayName) % TONES.length] ?? 'lavender');
  return {
    glyph: brand?.glyph ?? null,
    tone,
    initials: initialsOf(app.displayName),
    key: app.appIdentifier || app.displayName,
  };
}
