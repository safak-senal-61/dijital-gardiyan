import { api, isApiConfigured } from '@/lib/api';

import { loadSession } from '@/features/cloud/useSession';

import { fromApiLimit, toApiLimit } from './limitModel';
import type { AppLimit } from './useLimitsStore';

export { fromApiLimit, toApiLimit } from './limitModel';

/**
 * Limitlerin sunucu tarafı. Yerel depo çevrimdışı çalışmaya devam eder; oturum
 * varsa her değişiklik /v1/limits uçlarına yazılır. Sunucu yoksa fonksiyonlar
 * sessizce 'skipped' döner, arayüz bunu "yalnızca bu cihazda" olarak gösterir.
 */

export type RemoteResult = 'synced' | 'skipped' | 'error';

const token = async (): Promise<string | null> => {
  if (!isApiConfigured) return null;
  const session = await loadSession();
  if (session.status !== 'signed_in' || session.source !== 'api') return null;
  return session.accessToken;
};

export async function pushLimit(limit: AppLimit): Promise<RemoteResult> {
  const access = await token();
  if (!access) return 'skipped';
  try {
    await api.saveLimits(access, [toApiLimit(limit)]);
    return 'synced';
  } catch {
    return 'error';
  }
}

export async function removeLimitRemote(appIdentifier: string): Promise<RemoteResult> {
  const access = await token();
  if (!access) return 'skipped';
  try {
    await api.deleteLimit(access, appIdentifier);
    return 'synced';
  } catch {
    return 'error';
  }
}

/** Sunucudaki limitleri yerel listeye katar; oturum yoksa null döner. */
export async function pullLimits(): Promise<AppLimit[] | null> {
  const access = await token();
  if (!access) return null;
  try {
    const { limits } = await api.limits(access);
    return limits.map(fromApiLimit);
  } catch {
    return null;
  }
}
