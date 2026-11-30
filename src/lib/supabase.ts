import 'react-native-url-polyfill/auto';

import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { safeStorage } from '@/store/safeStorage';

import { env, isSupabaseConfigured } from './env';

/**
 * Supabase istemcisi. Kimlik jetonu SecureStore yerine AsyncStorage'da tutulur
 * çünkü oturum jetonu kısa ömürlüdür ve cihazda şifreleme gerektirmez;
 * hassas kullanım verisi cihazda kalır.
 */
export const supabase = createClient(
  env.supabaseUrl || 'https://placeholder.supabase.co',
  env.supabaseAnonKey || 'placeholder-anon-key',
  {
    auth: {
      storage: safeStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: Platform.OS === 'web',
    },
  },
);

if (Platform.OS !== 'web' && isSupabaseConfigured) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
