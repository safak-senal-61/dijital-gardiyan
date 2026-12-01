import { api } from '@/lib/api';
import { isSupabaseConfigured } from '@/lib/env';
import { supabase } from '@/lib/supabase';

import { anyAuthConfigured, loadSession } from '@/features/cloud/useSession';

import {
  mapLeaderboardRows,
  type LeaderboardResult,
  type RawLeaderboardRow,
} from './leaderboardModel';

export type { LeaderboardRow, LeaderboardResult } from './leaderboardModel';

const describe = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * Haftalık sıralama. Puan sunucuda hesaplanır: hedef %40, odak %30, görev %20,
 * gelişim %10. Odak ve görev verisi sunucuda doğrulanmadan 0 sayılır, yani
 * sıralama asla yalnızca "az ekran süresi" ile belirlenmez.
 */
export async function fetchWeeklyLeaderboard(weekStart?: string): Promise<LeaderboardResult> {
  if (!anyAuthConfigured) return { status: 'not_configured' };

  const session = await loadSession();
  if (session.status !== 'signed_in') return { status: 'signed_out' };

  if (session.source === 'api') {
    if (!session.accessToken) return { status: 'signed_out' };
    try {
      const result = await api.leaderboard(session.accessToken, weekStart);
      const rows = mapLeaderboardRows(
        result.entries.map((entry) => ({
          rank: entry.rank,
          user_id: entry.userId,
          username: entry.username,
          display_name: entry.displayName,
          avatar_url: null,
          points: entry.score,
          goal_rate: entry.daysTracked === 0 ? 0 : Math.round((entry.daysGoalMet / entry.daysTracked) * 100),
          focus_minutes: entry.focusMinutes,
          screen_minutes: 0,
          is_self: entry.userId === session.userId,
        })),
      );
      return { status: 'ready', rows };
    } catch (error) {
      return { status: 'error', message: describe(error) };
    }
  }

  if (!isSupabaseConfigured) return { status: 'not_configured' };
  const { data, error } = await supabase.rpc('weekly_leaderboard', {
    p_week_start: weekStart ?? null,
  });

  if (error) return { status: 'error', message: error.message };
  return { status: 'ready', rows: mapLeaderboardRows((data ?? []) as RawLeaderboardRow[]) };
}
