import { isSupabaseConfigured } from '@/lib/env';
import { supabase } from '@/lib/supabase';

import type { DayUsage } from '@/features/usage/types';

import { toDailyUsageRows } from './usageRows';

export type { DailyUsageRow } from './usageRows';
export { toDailyUsageRows } from './usageRows';

export type SyncResult =
  | { status: 'not_configured' }
  | { status: 'signed_out' }
  | { status: 'empty' }
  | { status: 'synced'; count: number }
  | { status: 'error'; message: string };

/**
 * Yalnızca gerçek cihaz ölçümleri yüklenir. Demo verisi asla gönderilmez;
 * çağıran taraf demo modunda bu fonksiyonu çalıştırmaz.
 */
export async function syncDailyUsage(days: readonly DayUsage[], goalSeconds: number): Promise<SyncResult> {
  if (!isSupabaseConfigured) return { status: 'not_configured' };

  const rows = toDailyUsageRows(days, goalSeconds);
  if (rows.length === 0) return { status: 'empty' };

  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return { status: 'signed_out' };

  const { error } = await supabase
    .from('daily_usage')
    .upsert(
      rows.map((row) => ({ ...row, user_id: userId })),
      { onConflict: 'user_id,usage_date' },
    );

  if (error) return { status: 'error', message: error.message };
  return { status: 'synced', count: rows.length };
}
