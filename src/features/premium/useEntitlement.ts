import { useQuery } from '@tanstack/react-query';

import { isSupabaseConfigured } from '@/lib/env';
import { supabase } from '@/lib/supabase';

export type EntitlementState =
  | { status: 'not_configured' }
  | { status: 'loading' }
  | { status: 'signed_out' }
  | { status: 'ready'; pro: boolean; family: boolean; expiresAt: string | null }
  | { status: 'error'; message: string };

/**
 * Premium yetkisi istemciden gelen bir bayrakla değil, sunucudaki
 * `subscriptions` kaydından (`has_entitlement`) okunur. Ödeme altyapısı
 * bağlanmadığı sürece satın alma akışı kapalıdır.
 */
export function useEntitlement(): { state: EntitlementState; isFetching: boolean } {
  const query = useQuery({
    queryKey: ['entitlement', 'pro'],
    enabled: isSupabaseConfigured,
    staleTime: 120_000,
    retry: 0,
    queryFn: async (): Promise<EntitlementState> => {
      const { data: session } = await supabase.auth.getSession();
      if (!session.session) return { status: 'signed_out' };

      const [pro, family, subscription] = await Promise.all([
        supabase.rpc('has_entitlement', { p_entitlement: 'pro' }),
        supabase.rpc('has_entitlement', { p_entitlement: 'family' }),
        supabase
          .from('subscriptions')
          .select('expires_at')
          .in('entitlement', ['pro', 'family'])
          .order('expires_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      if (pro.error) return { status: 'error', message: pro.error.message };

      return {
        status: 'ready',
        pro: Boolean(pro.data),
        family: Boolean(family.data && !family.error),
        expiresAt: subscription.data?.expires_at ?? null,
      };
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
