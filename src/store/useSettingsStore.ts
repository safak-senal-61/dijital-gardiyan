import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { safeStorage } from '@/store/safeStorage';

import type { ThemeName } from '@/design-system/tokens';

export type Language = 'tr' | 'en';

/**
 * Hareket seviyesi. 'off' seçildiğinde giriş animasyonları, kart titremeleri
 * ve açılış animasyonu tamamen durur (düşük donanımlı cihazlarda görülen
 * titreme/kırpışma şikayetini kullanıcı kendi kapatabilsin).
 */
export type MotionLevel = 'full' | 'soft' | 'off';

type SettingsState = {
  /** Diskteki ayarlar okundu mu? İlk kare yanlış yönlendirme yapmasın. */
  hydrated: boolean;
  hasOnboarded: boolean;
  theme: ThemeName;
  language: Language;
  /** Kullanıcının günlük ekran süresi hedefi (saniye). */
  dailyGoalSeconds: number;
  defaultFocusMinutes: number;
  /** Simgesi olmayan uygulamalar için ad + logoyu Apple kataloğundan çek. */
  logoLookup: boolean;
  /** Günlük yerel hatırlatma açık mı. */
  reminderEnabled: boolean;
  reminderHour: number;
  reminderMinute: number;
  /** Android'de telefonu sallayınca üst özet kartı gösterilsin mi. */
  shakePeekEnabled: boolean;
  /** Arayüz hareketleri: tam / hafif / kapalı. */
  motion: MotionLevel;
  /** Dokunsal geri bildirim (titreşim) açık mı. */
  haptics: boolean;
  /** Push + yerel bildirimler için kullanıcı tercihi. */
  notificationsEnabled: boolean;
  /** Uzun süre girilmeyince geri çağıran bildirimler. */
  reviveNudges: boolean;
  /** Geri çağırmalar daha sık (günlük ilk hafta + çift hatırlatma). */
  frequentRevive: boolean;
  setOnboarded: (value: boolean) => void;
  setTheme: (theme: ThemeName) => void;
  setLanguage: (language: Language) => void;
  setDailyGoal: (seconds: number) => void;
  setDefaultFocusMinutes: (minutes: number) => void;
  setLogoLookup: (value: boolean) => void;
  setReminder: (enabled: boolean, hour?: number, minute?: number) => void;
  setShakePeekEnabled: (value: boolean) => void;
  setMotion: (motion: MotionLevel) => void;
  setHaptics: (value: boolean) => void;
  setNotificationsEnabled: (value: boolean) => void;
  setReviveNudges: (value: boolean) => void;
  setFrequentRevive: (value: boolean) => void;
};

const THEMES: ThemeName[] = ['paper', 'ink'];
const LANGUAGES: Language[] = ['tr', 'en'];
const MOTIONS: MotionLevel[] = ['full', 'soft', 'off'];

function intOr(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function boolOr(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/**
 * Eski sürümden, bozulmuş kayıttan veya elle düzenlenmiş depodan gelen
 * değerleri güvenli aralığa çeker. Tema/dil gibi alanlar tanınmıyorsa
 * varsayılana döner; böylece açılışta okunamayan bir renk paleti yüzünden
 * ekran boş kalmaz.
 */
function sanitizeSettings(raw: unknown): Partial<SettingsState> {
  if (!raw || typeof raw !== 'object') return {};
  const value = raw as Record<string, unknown>;
  const out: Partial<SettingsState> = {};
  if ('hasOnboarded' in value) out.hasOnboarded = boolOr(value.hasOnboarded, false);
  if (THEMES.includes(value.theme as ThemeName)) out.theme = value.theme as ThemeName;
  if (LANGUAGES.includes(value.language as Language)) out.language = value.language as Language;
  if (MOTIONS.includes(value.motion as MotionLevel)) out.motion = value.motion as MotionLevel;
  if ('dailyGoalSeconds' in value) out.dailyGoalSeconds = intOr(value.dailyGoalSeconds, 4 * 60 * 60, 15 * 60, 16 * 60 * 60);
  if ('defaultFocusMinutes' in value) out.defaultFocusMinutes = intOr(value.defaultFocusMinutes, 25, 5, 240);
  if ('reminderHour' in value) out.reminderHour = intOr(value.reminderHour, 21, 0, 23);
  if ('reminderMinute' in value) out.reminderMinute = intOr(value.reminderMinute, 0, 0, 59);
  for (const key of [
    'logoLookup',
    'reminderEnabled',
    'shakePeekEnabled',
    'haptics',
    'notificationsEnabled',
    'reviveNudges',
    'frequentRevive',
  ] as const) {
    if (key in value) out[key] = boolOr(value[key], true);
  }
  return out;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      hydrated: false,
      hasOnboarded: false,
      theme: 'paper',
      language: 'tr',
      dailyGoalSeconds: 4 * 60 * 60,
      defaultFocusMinutes: 25,
      logoLookup: true,
      reminderEnabled: false,
      reminderHour: 21,
      reminderMinute: 0,
      shakePeekEnabled: true,
      motion: 'full',
      haptics: true,
      notificationsEnabled: true,
      reviveNudges: true,
      frequentRevive: true,
      setOnboarded: (hasOnboarded) => set({ hasOnboarded }),
      setTheme: (theme) => set({ theme }),
      setLanguage: (language) => set({ language }),
      setDailyGoal: (dailyGoalSeconds) => set({ dailyGoalSeconds }),
      setDefaultFocusMinutes: (defaultFocusMinutes) => set({ defaultFocusMinutes }),
      setLogoLookup: (logoLookup) => set({ logoLookup }),
      setReminder: (reminderEnabled, reminderHour, reminderMinute) =>
        set((state) => ({
          reminderEnabled,
          reminderHour: reminderHour ?? state.reminderHour,
          reminderMinute: reminderMinute ?? state.reminderMinute,
        })),
      setShakePeekEnabled: (shakePeekEnabled) => set({ shakePeekEnabled }),
      setMotion: (motion) => set({ motion }),
      setHaptics: (haptics) => set({ haptics }),
      setNotificationsEnabled: (notificationsEnabled) => set({ notificationsEnabled }),
      setReviveNudges: (reviveNudges) => set({ reviveNudges }),
      setFrequentRevive: (frequentRevive) => set({ frequentRevive }),
    }),
    {
      name: 'gardiyan-settings-v1',
      version: 2,
      storage: createJSONStorage(() => safeStorage),
      migrate: (persisted) => sanitizeSettings(persisted) as SettingsState,
      merge: (persisted, current) => ({ ...current, ...sanitizeSettings(persisted) }),
      onRehydrateStorage: () => () => {
        useSettingsStore.setState({ hydrated: true });
      },
      partialize: ({
        hasOnboarded,
        theme,
        language,
        dailyGoalSeconds,
        defaultFocusMinutes,
        logoLookup,
        reminderEnabled,
        reminderHour,
        reminderMinute,
        shakePeekEnabled,
        motion,
        haptics,
        notificationsEnabled,
        reviveNudges,
        frequentRevive,
      }) => ({
        hasOnboarded,
        theme,
        language,
        dailyGoalSeconds,
        defaultFocusMinutes,
        logoLookup,
        reminderEnabled,
        reminderHour,
        reminderMinute,
        shakePeekEnabled,
        motion,
        haptics,
        notificationsEnabled,
        reviveNudges,
        frequentRevive,
      }),
    },
  ),
);

/** Ayarlar diskten okunana kadar yönlendirme/ekran kararı vermeyin. */
export function useSettingsHydrated(): boolean {
  return useSettingsStore((s) => s.hydrated);
}
