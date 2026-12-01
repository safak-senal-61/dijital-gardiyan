/**
 * Uygulama kataloğu eşleştirme kuralları.
 *
 * Kaynak: Apple iTunes Search API (herkese açık, anahtar gerekmez). Bu API
 * yalnızca uygulama adı, paket kimliği ve logo adresi döndürür; hiçbir alan
 * tahminle doldurulmaz. Eşleşme skoru düşükse istemci kendi çizimini kullanır.
 */

export type CatalogEntry = {
  name: string;
  bundleId: string | null;
  artworkUrl: string | null;
  seller: string | null;
  genre: string | null;
  storeUrl: string | null;
};

/** Apple 100x100 logoyu 512x512'ye çevirir; başka alan adlarına dokunmaz. */
export function upscaleArtwork(url: string | null | undefined): string | null {
  if (!url) return null;
  if (!/^https:\/\/[a-z0-9.-]*mzstatic\.com\//i.test(url)) return null;
  return url.replace(/\/\d+x\d+bb\.(jpg|png|webp)$/i, '/512x512bb.$1');
}

const normalize = (value: string): string =>
  value
    .toLocaleLowerCase('tr-TR')
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * 0-120 arası skor. Paket kimliği birebir eşleşirse en yüksek puan verilir;
 * aksi hâlde ad benzerliğine bakılır.
 */
export function scoreMatch(entry: { name: string; bundleId?: string | null }, query: string, packageId?: string): number {
  if (packageId && entry.bundleId && entry.bundleId.toLowerCase() === packageId.toLowerCase()) return 120;

  const target = normalize(query);
  const name = normalize(entry.name);
  if (!target || !name) return 0;
  if (name === target) return 100;
  if (name.startsWith(target)) return 85;
  if (name.includes(target)) return 72;

  const targetWords = target.split(' ').filter(Boolean);
  const nameWords = new Set(name.split(' ').filter(Boolean));
  if (targetWords.length === 0) return 0;
  const hits = targetWords.filter((word) => nameWords.has(word)).length;
  return Math.round((hits / targetWords.length) * 60);
}

export const MIN_MATCH_SCORE = 55;

/** Adaylar arasından en iyi eşleşmeyi seçer; eşik altındaysa null döner. */
export function pickBestMatch(
  entries: readonly { name: string; bundleId?: string | null }[],
  query: string,
  packageId?: string,
): { index: number; score: number } | null {
  let bestIndex = -1;
  let bestScore = 0;
  entries.forEach((entry, index) => {
    const score = scoreMatch(entry, query, packageId);
    if (score > bestScore) {
      bestIndex = index;
      bestScore = score;
    }
  });
  if (bestIndex < 0 || bestScore < MIN_MATCH_SCORE) return null;
  return { index: bestIndex, score: bestScore };
}
