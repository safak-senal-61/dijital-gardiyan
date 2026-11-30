import { useQuery } from '@tanstack/react-query';

import { api } from '@/lib/api';
import { isSupabaseConfigured } from '@/lib/env';
import { supabase } from '@/lib/supabase';

import { anyAuthConfigured, loadSession } from '@/features/cloud/useSession';

import { levelFromXp, type LevelInfo } from './level';

export type XpState =
  | { status: 'not_configured' }
  | { status: 'loading' }
  | { status: 'signed_out' }
  | { status: 'ready'; total: number; level: LevelInfo; source: 'api' | 'supabase' }
  | { status: 'error'; message: string };

const describe = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * XP yalnızca sunucudaki kayıtlardan okunur. İstemci kendi XP değerini
 * göndermez; miktarı sunucu belirler (Worker'da `xp_ledger`, Supabase'de
 * `award_xp`). Worker bağlıysa tek doğru kaynak Worker'dır.
 */
export function useXp(): { state: XpState; isFetching: boolean } {
  const query = useQuery({
    queryKey: ['xp', 'total'],
    enabled: anyAuthConfigured,
    staleTime: 60_000,
    retry: 0,
    queryFn: async (): Promise<XpState> => {
      const session = await loadSession();
      if (session.status === 'not_configured') return { status: 'not_configured' };
      if (session.status !== 'signed_in') return { status: 'signed_out' };

      if (session.source === 'api') {
        if (!session.accessToken) return { status: 'signed_out' };
        try {
          const result = await api.xp(session.accessToken);
          return { status: 'ready', total: result.total, level: levelFromXp(result.total), source: 'api' };
        } catch (error) {
          return { status: 'error', message: describe(error) };
        }
      }

      if (!isSupabaseConfigured) return { status: 'not_configured' };
      const { data, error } = await supabase
        .from('xp_ledger')
        .select('amount')
        .order('created_at', { ascending: false })
        .limit(1000);

      if (error) return { status: 'error', message: error.message };
      const total = (data ?? []).reduce((sum, row) => sum + Number(row.amount ?? 0), 0);
      return { status: 'ready', total, level: levelFromXp(total), source: 'supabase' };
    },
  });

  if (!anyAuthConfigured) return { state: { status: 'not_configured' }, isFetching: false };
  if (query.data) return { state: query.data, isFetching: query.isFetching };
  if (query.isError) return { state: { status: 'error', message: String(query.error) }, isFetching: false };
  if (query.isPending) return { state: { status: 'loading' }, isFetching: true };
  return { state: { status: 'signed_out' }, isFetching: false };
}
