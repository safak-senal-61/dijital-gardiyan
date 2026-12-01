import { api } from '@/lib/api';

import { anyAuthConfigured, loadSession } from '@/features/cloud/useSession';

/** Arkadaş listesi ve gelen istekler; yalnızca sunucudan okunur. */

export type Friend = { userId: string; username: string; displayName: string; since: string };
export type FriendRequest = { userId: string; username: string; displayName: string; createdAt: string };

export type FriendsResult =
  | { status: 'ready'; friends: Friend[]; requests: FriendRequest[] }
  | { status: 'not_configured' }
  | { status: 'signed_out' }
  | { status: 'error'; message: string };

async function token(): Promise<string | null> {
  if (!anyAuthConfigured) return null;
  const session = await loadSession();
  if (session.status !== 'signed_in' || session.source !== 'api') return null;
  return session.accessToken;
}

export async function fetchFriends(): Promise<FriendsResult> {
  const access = await token();
  if (!access) return anyAuthConfigured ? { status: 'signed_out' } : { status: 'not_configured' };
  try {
    const [list, pending] = await Promise.all([api.friends(access), api.friendRequests(access)]);
    return { status: 'ready', friends: list.friends, requests: pending.requests };
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : String(error) };
  }
}

export type FriendActionResult = { status: 'ok' } | { status: 'skipped' } | { status: 'error'; message: string };

export async function acceptRequest(username: string): Promise<FriendActionResult> {
  const access = await token();
  if (!access) return { status: 'skipped' };
  try {
    await api.acceptFriend(access, username);
    return { status: 'ok' };
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : String(error) };
  }
}

export async function removeFriend(username: string): Promise<FriendActionResult> {
  const access = await token();
  if (!access) return { status: 'skipped' };
  try {
    await api.removeFriend(access, username);
    return { status: 'ok' };
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : String(error) };
  }
}
