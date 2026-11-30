import { isSupabaseConfigured } from '@/lib/env';
import { supabase } from '@/lib/supabase';

import { mapLeaderboardRows, type LeaderboardRow, type LeaderboardResult, type RawLeaderboardRow } from './leaderboardModel';

export type { LeaderboardRow, LeaderboardResult } from './leaderboardModel';

export async function fetchWeeklyLeaderboard(weekStart?: string): Promise<LeaderboardResult> {
  if (!isSupabaseConfigured) return { status: 'not_configured' };

  const { data: session } = await supabase.auth.getSession();
  if (!session.session) return { status: 'signed_out' };

  const { data, error } = await supabase.rpc('weekly_leaderboard', {
    p_week_start: weekStart ?? null,
  });

  if (error) return { status: 'error', message: error.message };

  const rows = mapLeaderboardRows((data ?? []) as RawLeaderboardRow[]);
  return { status: 'ready', rows };
}
