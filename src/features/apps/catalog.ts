/**
 * Uygulama adı → gerçek ad + logo çözümlemesi.
 *
 * Kaynak Apple'ın herkese açık iTunes Search API'si. İstek doğrudan cihazdan
 * yapılır (API CORS'a açık), böylece araya sunucu girmez; yalnızca uygulama adı
 * gönderilir, kullanıcı ya da cihaz kimliği gönderilmez.
 *
 * Eşleşme zayıfsa hiçbir şey uydurulmaz: `null` döner ve arayüz kendi çizimini
 * kullanmaya devam eder.
 */

/**
 * Cihazın verdiği ad gerçek bir ad mı? Paket kimliği (com.whatsapp), boş ya da
 * tek kelimelik teknik bir dize ise katalog adı tercih edilir.
 */
export function isRawName(appIdentifier: string, displayName: string | null | undefined): boolean {
  const name = (displayName ?? '').trim();
  if (!name) return true;
  if (name.toLowerCase() === appIdentifier.trim().toLowerCase()) return true;
  const looksLikePackage = /^[a-z0-9_]+(\.[a-z0-9_]+){1,}$/i.test(name);
  return looksLikePackage;
}

/** Cihaz adı anlamlıysa onu korur; değilse katalogdaki gerçek adı kullanır. */
export function preferDisplayName(
  appIdentifier: string,
  displayName: string | null | undefined,
  catalogName: string | null | undefined,
): string {
  const device = (displayName ?? '').trim();
  const catalog = (catalogName ?? '').trim();
  if (device && !isRawName(appIdentifier, device)) return device;
  return catalog || device || appIdentifier;
}

export type CatalogHit = {
  name: string;
  bundleId: string | null;
  artworkUrl: string | null;
  storeUrl: string | null;
};

const ITUNES_SEARCH = 'https://itunes.apple.com/search';

export function buildSearchUrl(term: string, country = 'tr'): string {
  const params = new URLSearchParams({
    term: term.trim(),
    entity: 'software',
    limit: '8',
    country,
  });
  return `${ITUNES_SEARCH}?${params.toString()}`;
}

const normalize = (value: string): string =>
  value
    .toLocaleLowerCase('tr-TR')
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** 0-100 arası ad benzerliği; paket kimliği birebir eşleşirse 120. */
export function nameScore(name: string, term: string, bundleId?: string | null, packageId?: string): number {
  if (packageId && bundleId && bundleId.toLowerCase() === packageId.toLowerCase()) return 120;
  const target = normalize(term);
  const candidate = normalize(name);
  if (!target || !candidate) return 0;
  if (candidate === target) return 100;
  if (candidate.startsWith(target)) return 85;
  if (candidate.includes(target)) return 72;
  const words = target.split(' ').filter(Boolean);
  if (words.length === 0) return 0;
  const bag = new Set(candidate.split(' ').filter(Boolean));
  return Math.round((words.filter((word) => bag.has(word)).length / words.length) * 60);
}

/** Apple dışı bir alan adından logo yüklenmez. */
export function isAllowedArtwork(url: unknown): url is string {
  return typeof url === 'string' && /^https:\/\/[a-z0-9.-]*mzstatic\.com\//i.test(url);
}

/** 100x100 logoyu 512x512'ye yükseltir. */
export function upscale(url: string): string {
  return url.replace(/\/\d+x\d+bb\.(jpg|png|webp)$/i, '/512x512bb.$1');
}

export const MIN_SCORE = 55;

type ItunesRow = {
  trackName?: unknown;
  bundleId?: unknown;
  artworkUrl512?: unknown;
  artworkUrl100?: unknown;
  trackViewUrl?: unknown;
};

export function parseResults(payload: unknown, term: string, packageId?: string): CatalogHit | null {
  const rows = (payload as { results?: unknown } | null)?.results;
  if (!Array.isArray(rows)) return null;

  let best: { hit: CatalogHit; score: number } | null = null;
  for (const raw of rows as ItunesRow[]) {
    const name = typeof raw.trackName === 'string' ? raw.trackName : '';
    if (!name) continue;
    const artwork = isAllowedArtwork(raw.artworkUrl512)
      ? raw.artworkUrl512
      : isAllowedArtwork(raw.artworkUrl100)
        ? raw.artworkUrl100
        : null;
    const bundleId = typeof raw.bundleId === 'string' ? raw.bundleId : null;
    const hit: CatalogHit = {
      name,
      bundleId,
      artworkUrl: artwork ? upscale(artwork) : null,
      storeUrl: typeof raw.trackViewUrl === 'string' ? raw.trackViewUrl : null,
    };
    const score = nameScore(name, term, bundleId, packageId);
    if (!best || score > best.score) best = { hit, score };
  }

  if (!best || best.score < MIN_SCORE) return null;
  return best.hit;
}

export type LookupOptions = {
  /** Paket kimliği varsa birebir eşleşme için kullanılır. */
  packageId?: string;
  /** Testlerde ve çevrimdışı durumda devre dışı bırakmak için. */
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

export async function lookupCatalog(term: string, options: LookupOptions = {}): Promise<CatalogHit | null> {
  const query = term.trim();
  if (query.length < 2) return null;

  const doFetch = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 6000);
  try {
    const response = await doFetch(buildSearchUrl(query), {
      headers: { accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    return parseResults(await response.json(), query, options.packageId);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
