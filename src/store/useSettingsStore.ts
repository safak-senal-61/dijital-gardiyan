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
  /** Push + yerel bildirimler için kullanıcı tercihi. */
  notificationsEnabled: boolean;
  /** Uzun süre girilmeyince geri çağıran bildirimler. */
  reviveNudges: boolean;
  setOnboarded: (value: boolean) => void;
  setTheme: (theme: ThemeName) => void;
  setLanguage: (language: Language) => void;
  setDailyGoal: (seconds: number) => void;
  setDefaultFocusMinutes: (minutes: number) => void;
  setLogoLookup: (value: boolean) => void;
  setReminder: (enabled: boolean, hour?: number, minute?: number) => void;
  setShakePeekEnabled: (value: boolean) => void;
  setMotion: (motion: MotionLevel) => void;
  setNotificationsEnabled: (value: boolean) => void;
  setReviveNudges: (value: boolean) => void;
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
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
      notificationsEnabled: true,
      reviveNudges: true,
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
      setNotificationsEnabled: (notificationsEnabled) => set({ notificationsEnabled }),
      setReviveNudges: (reviveNudges) => set({ reviveNudges }),
    }),
    {
      name: 'gardiyan-settings-v1',
      storage: createJSONStorage(() => safeStorage),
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
        notificationsEnabled,
        reviveNudges,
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
        notificationsEnabled,
        reviveNudges,
      }),
    },
  ),
);
