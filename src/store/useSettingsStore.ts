import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { safeStorage } from '@/store/safeStorage';

import type { ThemeName } from '@/design-system/tokens';

export type Language = 'tr' | 'en';

type SettingsState = {
  hasOnboarded: boolean;
  theme: ThemeName;
  language: Language;
  /** Kullanıcının günlük ekran süresi hedefi (saniye). */
  dailyGoalSeconds: number;
  defaultFocusMinutes: number;
  /** Yalnızca önizleme amaçlı ÖRNEK veri gösterimi. Gerçek kullanıcı verisi değildir. */
  demoMode: boolean;
  /** Simgesi olmayan uygulamalar için ad + logoyu Apple kataloğundan çek. */
  logoLookup: boolean;
  /** Günlük yerel hatırlatma açık mı. */
  reminderEnabled: boolean;
  reminderHour: number;
  reminderMinute: number;
  /** Android'de telefonu sallayınca üst özet kartı gösterilsin mi. */
  shakePeekEnabled: boolean;
  setOnboarded: (value: boolean) => void;
  setTheme: (theme: ThemeName) => void;
  setLanguage: (language: Language) => void;
  setDailyGoal: (seconds: number) => void;
  setDefaultFocusMinutes: (minutes: number) => void;
  setDemoMode: (value: boolean) => void;
  setLogoLookup: (value: boolean) => void;
  setReminder: (enabled: boolean, hour?: number, minute?: number) => void;
  setShakePeekEnabled: (value: boolean) => void;
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      hasOnboarded: false,
      theme: 'paper',
      language: 'tr',
      dailyGoalSeconds: 4 * 60 * 60,
      defaultFocusMinutes: 25,
      demoMode: false,
      logoLookup: true,
      reminderEnabled: false,
      reminderHour: 21,
      reminderMinute: 0,
      shakePeekEnabled: true,
      setOnboarded: (hasOnboarded) => set({ hasOnboarded }),
      setTheme: (theme) => set({ theme }),
      setLanguage: (language) => set({ language }),
      setDailyGoal: (dailyGoalSeconds) => set({ dailyGoalSeconds }),
      setDefaultFocusMinutes: (defaultFocusMinutes) => set({ defaultFocusMinutes }),
      setDemoMode: (demoMode) => set({ demoMode }),
      setLogoLookup: (logoLookup) => set({ logoLookup }),
      setReminder: (reminderEnabled, reminderHour, reminderMinute) =>
        set((state) => ({
          reminderEnabled,
          reminderHour: reminderHour ?? state.reminderHour,
          reminderMinute: reminderMinute ?? state.reminderMinute,
        })),
      setShakePeekEnabled: (shakePeekEnabled) => set({ shakePeekEnabled }),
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
        demoMode,
        logoLookup,
        reminderEnabled,
        reminderHour,
        reminderMinute,
      }) => ({
        hasOnboarded,
        theme,
        language,
        dailyGoalSeconds,
        defaultFocusMinutes,
        demoMode,
        logoLookup,
        reminderEnabled,
        reminderHour,
        reminderMinute,
      }),
    },
  ),
);
