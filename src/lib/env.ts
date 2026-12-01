import Constants from 'expo-constants';

/**
 * Ortam değişkenleri yalnızca EXPO_PUBLIC_ önekiyle istemciye taşınır.
 * Service role key burada asla bulunmaz.
 */
type Extra = { supabaseUrl?: string; supabaseAnonKey?: string; apiUrl?: string; oneSignalAppId?: string };

const extra = (Constants.expoConfig?.extra ?? {}) as Extra;

export const env = {
  /** Cloudflare Workers API adresi (ör. https://dijital-gardiyan-api.<hesap>.workers.dev) */
  apiUrl: (process.env.EXPO_PUBLIC_API_URL ?? extra.apiUrl ?? '').replace(/\/+$/, ''),
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? extra.supabaseUrl ?? '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? extra.supabaseAnonKey ?? '',
  revenueCatIosKey: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? '',
  revenueCatAndroidKey: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY ?? '',
  oneSignalAppId: process.env.EXPO_PUBLIC_ONESIGNAL_APP_ID ?? extra.oneSignalAppId ?? '',
  posthogKey: process.env.EXPO_PUBLIC_POSTHOG_KEY ?? '',
  sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN ?? '',
} as const;

export const isSupabaseConfigured = Boolean(env.supabaseUrl && env.supabaseAnonKey);
/** API adresi varsa veri katmanı Cloudflare Worker üzerinden çalışır. */
export const apiBaseUrl = env.apiUrl;
export const isApiConfigured = Boolean(apiBaseUrl);
