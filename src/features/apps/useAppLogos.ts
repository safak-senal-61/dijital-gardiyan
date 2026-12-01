import { useEffect, useMemo, useState } from 'react';

import { safeStorage } from '@/store/safeStorage';

import { lookupCatalog, type CatalogHit } from './catalog';
import type { AppUsageEntry } from '@/features/usage/types';

/**
 * Simgesi cihazdan gelmeyen uygulamalar için katalogdan gerçek ad + logo çeker.
 *
 * - Yalnızca eksik olanlar, en fazla 6 uygulama, sırayla sorgulanır.
 * - Sonuçlar 30 gün cihazda saklanır; aynı uygulama tekrar sorgulanmaz.
 * - Demo modda veya kullanıcı kapattığında hiç ağ isteği yapılmaz.
 */

const CACHE_KEY = 'gardiyan-app-catalog-v1';
const TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_LOOKUPS = 6;

export type AppLogo = {
  name: string | null;
  iconUri: string | null;
  storeUrl: string | null;
  fetchedAt: string;
};

type Cache = Record<string, AppLogo>;

let memory: Cache | null = null;
let memoryPromise: Promise<Cache> | null = null;

async function readCache(): Promise<Cache> {
  if (memory) return memory;
  if (memoryPromise) return memoryPromise;
  memoryPromise = (async () => {
    try {
      const raw = await safeStorage.getItem(CACHE_KEY);
      const parsed = raw ? (JSON.parse(raw) as Cache) : {};
      memory = parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      memory = {};
    }
    return memory;
  })();
  return memoryPromise;
}

async function writeCache(cache: Cache): Promise<void> {
  memory = cache;
  try {
    await safeStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Depolama başarısız olsa da bellek önbelleği çalışmaya devam eder.
  }
}

const isFresh = (entry: AppLogo): boolean => Date.now() - Date.parse(entry.fetchedAt) < TTL_MS;

const toEntry = (hit: CatalogHit): AppLogo => ({
  name: hit.name,
  iconUri: hit.artworkUrl,
  storeUrl: hit.storeUrl,
  fetchedAt: new Date().toISOString(),
});

/** Testlerden ve ayarlardan önbelleği temizlemek için. */
export async function clearLogoCache(): Promise<void> {
  memory = {};
  await writeCache({});
}

export type LogoMap = Record<string, { displayName: string; iconUri?: string; storeUrl?: string }>;

export function useAppLogos(apps: readonly AppUsageEntry[], enabled: boolean): LogoMap {
  const [cache, setCache] = useState<Cache>(memory ?? {});

  const key = apps
    .map((app) => `${app.appIdentifier}|${app.displayName}|${app.iconUri ? '1' : '0'}`)
    .join(',');

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    void (async () => {
      const stored = await readCache();
      if (cancelled) return;
      setCache({ ...stored });

      const pending = apps
        .filter((app) => !app.iconUri && app.appIdentifier.length > 0)
        .filter((app) => {
          const hit = stored[app.appIdentifier];
          return !hit || !isFresh(hit);
        })
        .slice(0, MAX_LOOKUPS);
      if (pending.length === 0) return;

      const next: Cache = { ...stored };
      let changed = false;
      for (const app of pending) {
        if (cancelled) return;
        const hit = await lookupCatalog(app.displayName, { packageId: app.appIdentifier });
        if (hit) {
          next[app.appIdentifier] = toEntry(hit);
          changed = true;
          if (!cancelled) setCache({ ...next });
        }
      }
      if (changed) await writeCache(next);
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);

  return useMemo(() => {
    const map: LogoMap = {};
    for (const app of apps) {
      const hit = cache[app.appIdentifier];
      if (!hit) continue;
      map[app.appIdentifier] = {
        displayName: hit.name ?? app.displayName,
        iconUri: hit.iconUri ?? undefined,
        storeUrl: hit.storeUrl ?? undefined,
      };
    }
    return map;
  }, [apps, cache]);
}
