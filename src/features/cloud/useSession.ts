import { useEffect, useState } from 'react';

import { api, isApiConfigured, type ApiSession } from '@/lib/api';
import { isSupabaseConfigured } from '@/lib/env';
import { supabase } from '@/lib/supabase';

export type AuthSource = 'api' | 'supabase';

export type SessionState =
  | { status: 'not_configured' }
  | { status: 'loading' }
  | { status: 'signed_out' }
  | {
      status: 'signed_in';
      userId: string;
      email: string | null;
      username: string | null;
      source: AuthSource;
      accessToken: string | null;
    };

/** Arayüz dışındaki yardımcılar (veri katmanı) için son bilinen oturum. */
let cached: SessionState = { status: 'loading' };
let inflight: Promise<SessionState> | null = null;

export function getCachedSession(): SessionState {
  return cached;
}

function setCached(next: SessionState): SessionState {
  cached = next;
  return next;
}

export const anyAuthConfigured = isApiConfigured || isSupabaseConfigured;

/**
 * Oturumu yükler. API adresi varsa Cloudflare Worker jetonu, yoksa Supabase
 * oturumu kullanılır. Hiçbiri yoksa istek atılmaz ve ekranlar "bağlı değil" der.
 */
export async function loadSession(): Promise<SessionState> {
  if (inflight) return inflight;

  inflight = (async (): Promise<SessionState> => {
    if (isApiConfigured) {
      const stored = await api.loadStoredSession();
      return stored
        ? setCached({
            status: 'signed_in',
            userId: stored.user.id,
            email: stored.user.email,
            username: stored.user.username,
            source: 'api',
            accessToken: stored.token,
          })
        : setCached({ status: 'signed_out' });
    }

    if (!isSupabaseConfigured) return setCached({ status: 'not_configured' });

    const { data } = await supabase.auth.getSession();
    const session = data.session;
    return setCached(
      session
        ? {
            status: 'signed_in',
            userId: session.user.id,
            email: session.user.email ?? null,
            username: (session.user.user_metadata?.username as string | undefined) ?? null,
            source: 'supabase',
            accessToken: session.access_token,
          }
        : { status: 'signed_out' },
    );
  })();

  try {
    return await inflight;
  } finally {
    inflight = null;
  }
}

/** Worker oturumunu kaydeder ve bellekteki durumu günceller. */
export async function applyApiSession(session: ApiSession): Promise<SessionState> {
  await api.saveSession(session);
  return setCached({
    status: 'signed_in',
    userId: session.user.id,
    email: session.user.email,
    username: session.user.username,
    source: 'api',
    accessToken: session.token,
  });
}

export async function clearApiSession(): Promise<SessionState> {
  if (cached.status === 'signed_in' && cached.source === 'api' && cached.accessToken) {
    try {
      await api.logout(cached.accessToken);
    } catch {
      // Sunucu erişilemezse yerel jeton yine silinir; oturum kapanmış sayılır.
    }
  }
  await api.clearSession();
  return setCached({ status: 'signed_out' });
}

export function useSession(): SessionState {
  const [state, setState] = useState<SessionState>(cached.status === 'loading' ? { status: 'loading' } : cached);

  useEffect(() => {
    let active = true;
    void loadSession().then((next) => {
      if (active) setState(next);
    });

    if (!isSupabaseConfigured || isApiConfigured) {
      return () => {
        active = false;
      };
    }

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = setCached(
        session
          ? {
              status: 'signed_in',
              userId: session.user.id,
              email: session.user.email ?? null,
              username: (session.user.user_metadata?.username as string | undefined) ?? null,
              source: 'supabase',
              accessToken: session.access_token,
            }
          : { status: 'signed_out' },
      );
      if (active) setState(next);
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return state;
}
