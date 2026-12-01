import { useQuery } from '@tanstack/react-query';

import { anyAuthConfigured } from '@/features/cloud/useSession';

import { fetchWeeklyLeaderboard } from './leaderboard';

/**
 * Haftalık sıralamayı sunucudan okur. Supabase yapılandırılmadığında istek
 * atılmaz; ekran bunu "sunucu bağlı değil" durumu olarak gösterir.
 */
export function useLeaderboard() {
  return useQuery({
    queryKey: ['leaderboard', 'weekly'],
    queryFn: () => fetchWeeklyLeaderboard(),
    enabled: anyAuthConfigured,
    staleTime: 60_000,
    retry: 0,
  });
}
