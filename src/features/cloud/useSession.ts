import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';

import { isSupabaseConfigured } from '@/lib/env';
import { supabase } from '@/lib/supabase';

export type SessionState =
  | { status: 'not_configured' }
  | { status: 'loading' }
  | { status: 'signed_out' }
  | { status: 'signed_in'; session: Session };

/**
 * Oturum durumu tek yerden okunur. Supabase anahtarları yoksa istek atılmaz,
 * ekranlar "yapılandırılmadı" durumunu gösterir.
 */
export function useSession(): SessionState {
  const [state, setState] = useState<SessionState>(
    isSupabaseConfigured ? { status: 'loading' } : { status: 'not_configured' },
  );

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setState(data.session ? { status: 'signed_in', session: data.session } : { status: 'signed_out' });
    });

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setState(session ? { status: 'signed_in', session } : { status: 'signed_out' });
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return state;
}
