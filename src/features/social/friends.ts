import { api, ApiError } from '@/lib/api';
import { isSupabaseConfigured } from '@/lib/env';
import { supabase } from '@/lib/supabase';

import { anyAuthConfigured, loadSession } from '@/features/cloud/useSession';

import { mapProfileHits, type ProfileHit, type RawProfileHit } from './profileRows';

export type { ProfileHit } from './profileRows';
export { mapProfileHits } from './profileRows';

/**
 * Kullanıcı adı/rumuz araması. API bağlıysa Worker üzerinden, değilse
 * Supabase `search_profiles` fonksiyonuyla yapılır.
 */
export async function searchProfiles(query: string): Promise<ProfileHit[]> {
  const term = query.trim();
  if (!anyAuthConfigured || term.length < 2) return [];

  const session = await loadSession();
  if (session.status !== 'signed_in') return [];

  if (session.source === 'api') {
    if (!session.accessToken) return [];
    const { results } = await api.searchFriends(session.accessToken, term);
    return mapProfileHits(
      results.map((row) => ({
        user_id: row.userId,
        username: row.username,
        display_name: row.displayName,
        avatar_url: row.avatarUrl,
      })),
    );
  }

  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase.rpc('search_profiles', { p_query: term, p_limit: 10 });
  if (error) throw new Error(error.message);
  return mapProfileHits((data ?? []) as RawProfileHit[]);
}

export type FriendRequestResult =
  | { status: 'sent' }
  | { status: 'not_configured' }
  | { status: 'signed_out' }
  | { status: 'error'; message: string };

const describe = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export async function sendFriendRequest(receiver: { userId: string; username: string }): Promise<FriendRequestResult> {
  if (!anyAuthConfigured) return { status: 'not_configured' };

  const session = await loadSession();
  if (session.status !== 'signed_in') return { status: 'signed_out' };

  if (session.source === 'api') {
    if (!session.accessToken) return { status: 'signed_out' };
    try {
      await api.friendRequest(session.accessToken, receiver.username);
      return { status: 'sent' };
    } catch (error) {
      if (error instanceof ApiError && error.code === 'already_exists') return { status: 'sent' };
      return { status: 'error', message: describe(error) };
    }
  }

  if (!isSupabaseConfigured) return { status: 'not_configured' };
  const { error } = await supabase
    .from('friendships')
    .insert({ requester_id: session.userId, receiver_id: receiver.userId, status: 'pending' });

  if (error) {
    // Aynı isteği ikinci kez göndermek hata değil, zaten bekliyor demektir.
    if (error.code === '23505') return { status: 'sent' };
    return { status: 'error', message: error.message };
  }
  return { status: 'sent' };
}
