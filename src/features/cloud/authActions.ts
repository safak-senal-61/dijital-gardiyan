import { api } from '@/lib/api';
import { isApiConfigured, isSupabaseConfigured } from '@/lib/env';

import { applyApiSession } from './useSession';

export type AuthMode = 'api' | 'supabase' | 'none';

/** Kimlik doğrulamanın hangi altyapıyla yapılacağını tek yerden belirler. */
export const authMode: AuthMode = isApiConfigured ? 'api' : isSupabaseConfigured ? 'supabase' : 'none';

export const isAuthConfigured = authMode !== 'none';

const describe = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export type AuthOutcome = { ok: true } | { ok: false; message: string };

/**
 * Cloudflare Worker ile giriş. Başarılı olursa jeton cihazda saklanır ve
 * oturum durumu güncellenir; başarısızsa hiçbir yerde "giriş yapıldı" denmez.
 */
export async function signInWithApi(email: string, password: string): Promise<AuthOutcome> {
  try {
    const session = await api.signIn({ email, password });
    await applyApiSession(session);
    return { ok: true };
  } catch (error) {
    return { ok: false, message: describe(error) };
  }
}

export async function signUpWithApi(email: string, username: string, password: string): Promise<AuthOutcome> {
  try {
    const session = await api.signUp({ email, username, password });
    await applyApiSession(session);
    return { ok: true };
  } catch (error) {
    return { ok: false, message: describe(error) };
  }
}
