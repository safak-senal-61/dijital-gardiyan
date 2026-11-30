import { useQuery } from '@tanstack/react-query';

import { isSupabaseConfigured } from '@/lib/env';
import { supabase } from '@/lib/supabase';

import { levelFromXp, type LevelInfo } from './level';

export type XpState =
  | { status: 'not_configured' }
  | { status: 'loading' }
  | { status: 'signed_out' }
  | { status: 'ready'; total: number; level: LevelInfo }
  | { status: 'error'; message: string };

/**
 * XP yalnızca sunucudaki `xp_ledger` kayıtlarından okunur. İstemci kendi XP
 * değerini göndermez; kayıtlar `award_xp` fonksiyonuyla yazılır.
 */
export function useXp(): { state: XpState; isFetching: boolean } {
  const query = useQuery({
    queryKey: ['xp', 'total'],
    enabled: isSupabaseConfigured,
    staleTime: 60_000,
    retry: 0,
    queryFn: async (): Promise<XpState> => {
      const { data: session } = await supabase.auth.getSession();
      if (!session.session) return { status: 'signed_out' };

      const { data, error } = await supabase
        .from('xp_ledger')
        .select('amount')
        .order('created_at', { ascending: false })
        .limit(1000);

      if (error) return { status: 'error', message: error.message };

      const total = (data ?? []).reduce((sum, row) => sum + Number(row.amount ?? 0), 0);
      return { status: 'ready', total, level: levelFromXp(total) };
    },
  });

  if (!isSupabaseConfigured) return { state: { status: 'not_configured' }, isFetching: false };
  if (query.data) return { state: query.data, isFetching: query.isFetching };
  if (query.isError) {
    return { state: { status: 'error', message: String(query.error) }, isFetching: false };
  }
  if (query.isPending) return { state: { status: 'loading' }, isFetching: true };
  return { state: { status: 'signed_out' }, isFetching: false };
}
