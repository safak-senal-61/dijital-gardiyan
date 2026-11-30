import { api } from '@/lib/api';
import { isSupabaseConfigured } from '@/lib/env';
import { supabase } from '@/lib/supabase';

import type { DayUsage } from '@/features/usage/types';

import { loadSession } from './useSession';
import { toDailyUsageRows } from './usageRows';

export type { DailyUsageRow } from './usageRows';
export { toDailyUsageRows } from './usageRows';

export type SyncResult =
  | { status: 'not_configured' }
  | { status: 'signed_out' }
  | { status: 'empty' }
  | { status: 'synced'; count: number }
  | { status: 'error'; message: string };

const describe = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * Yalnızca gerçek cihaz ölçümleri yüklenir. Demo verisi asla gönderilmez;
 * çağıran taraf demo modunda bu fonksiyonu çalıştırmaz.
 * API adresi varsa Cloudflare Worker'a, yoksa Supabase'e yazar.
 */
export async function syncDailyUsage(days: readonly DayUsage[], goalSeconds: number): Promise<SyncResult> {
  const rows = toDailyUsageRows(days, goalSeconds);
  if (rows.length === 0) return { status: 'empty' };

  const session = await loadSession();
  if (session.status === 'not_configured') return { status: 'not_configured' };
  if (session.status !== 'signed_in') return { status: 'signed_out' };

  if (session.source === 'api') {
    if (!session.accessToken) return { status: 'signed_out' };
    try {
      const result = await api.syncUsage(
        session.accessToken,
        rows.map((row) => ({
          date: row.usage_date,
          totalSeconds: row.total_seconds,
          goalSeconds: row.goal_seconds,
        })),
      );
      // Sunucunun reddettiği gün varsa yalnızca gerçekten yazılanı bildir.
      if (result.saved === 0) return { status: 'error', message: 'Sunucu hiçbir günü kabul etmedi (tarih/aralık doğrulaması).' };
      return { status: 'synced', count: result.saved };
    } catch (error) {
      return { status: 'error', message: describe(error) };
    }
  }

  if (!isSupabaseConfigured) return { status: 'not_configured' };

  const { error } = await supabase
    .from('daily_usage')
    .upsert(
      rows.map((row) => ({ ...row, user_id: session.userId })),
      { onConflict: 'user_id,usage_date' },
    );

  if (error) return { status: 'error', message: error.message };
  return { status: 'synced', count: rows.length };
}
