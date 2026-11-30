import { isSupabaseConfigured } from '@/lib/env';
import { supabase } from '@/lib/supabase';

import { mapProfileHits, type ProfileHit, type RawProfileHit } from './profileRows';

export type { ProfileHit } from './profileRows';
export { mapProfileHits } from './profileRows';

export async function searchProfiles(query: string): Promise<ProfileHit[]> {
  const term = query.trim();
  if (!isSupabaseConfigured || term.length < 2) return [];

  const { data, error } = await supabase.rpc('search_profiles', { p_query: term, p_limit: 10 });
  if (error) throw new Error(error.message);

  return mapProfileHits((data ?? []) as RawProfileHit[]);
}

export type FriendRequestResult =
  | { status: 'sent' }
  | { status: 'not_configured' }
  | { status: 'signed_out' }
  | { status: 'error'; message: string };

export async function sendFriendRequest(receiverId: string): Promise<FriendRequestResult> {
  if (!isSupabaseConfigured) return { status: 'not_configured' };

  const { data: session } = await supabase.auth.getSession();
  const requesterId = session.session?.user.id;
  if (!requesterId) return { status: 'signed_out' };

  const { error } = await supabase
    .from('friendships')
    .insert({ requester_id: requesterId, receiver_id: receiverId, status: 'pending' });

  if (error) {
    // Aynı isteği ikinci kez göndermek hata değil, zaten bekliyor demektir.
    if (error.code === '23505') return { status: 'sent' };
    return { status: 'error', message: error.message };
  }
  return { status: 'sent' };
}
