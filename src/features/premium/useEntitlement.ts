import { useQuery } from '@tanstack/react-query';

import { api } from '@/lib/api';
import { isSupabaseConfigured } from '@/lib/env';
import { supabase } from '@/lib/supabase';

import { anyAuthConfigured, loadSession } from '@/features/cloud/useSession';

export type EntitlementState =
  | { status: 'not_configured' }
  | { status: 'loading' }
  | { status: 'signed_out' }
  | { status: 'ready'; pro: boolean; family: boolean; expiresAt: string | null; purchaseEnabled: boolean }
  | { status: 'error'; message: string };

const describe = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * Premium yetkisi istemciden gelen bir bayrakla değil, sunucudaki abonelik
 * kaydından okunur. Ödeme altyapısı bağlı olmadığı için `purchaseEnabled`
 * daima false döner ve ekran bunu açıkça yazar.
 */
export function useEntitlement(): { state: EntitlementState; isFetching: boolean } {
  const query = useQuery({
    queryKey: ['entitlement', 'pro'],
    enabled: anyAuthConfigured,
    staleTime: 120_000,
    retry: 0,
    queryFn: async (): Promise<EntitlementState> => {
      const session = await loadSession();
      if (session.status === 'not_configured') return { status: 'not_configured' };
      if (session.status !== 'signed_in') return { status: 'signed_out' };

      if (session.source === 'api') {
        if (!session.accessToken) return { status: 'signed_out' };
        try {
          const result = await api.entitlement(session.accessToken);
          return {
            status: 'ready',
            pro: result.pro,
            family: result.family,
            expiresAt: result.expiresAt,
            purchaseEnabled: result.purchaseEnabled,
          };
        } catch (error) {
          return { status: 'error', message: describe(error) };
        }
      }

      if (!isSupabaseConfigured) return { status: 'not_configured' };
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
        purchaseEnabled: false,
      };
    },
  });

  if (!anyAuthConfigured) return { state: { status: 'not_configured' }, isFetching: false };
  if (query.data) return { state: query.data, isFetching: query.isFetching };
  if (query.isError) return { state: { status: 'error', message: String(query.error) }, isFetching: false };
  if (query.isPending) return { state: { status: 'loading' }, isFetching: true };
  return { state: { status: 'signed_out' }, isFetching: false };
}
