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
  setOnboarded: (value: boolean) => void;
  setTheme: (theme: ThemeName) => void;
  setLanguage: (language: Language) => void;
  setDailyGoal: (seconds: number) => void;
  setDefaultFocusMinutes: (minutes: number) => void;
  setDemoMode: (value: boolean) => void;
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      hasOnboarded: false,
      theme: 'paper',
      language: 'tr',
      dailyGoalSeconds: 4 * 60 * 60,
      defaultFocusMinutes: 25,
      demoMode: true,
      setOnboarded: (hasOnboarded) => set({ hasOnboarded }),
      setTheme: (theme) => set({ theme }),
      setLanguage: (language) => set({ language }),
      setDailyGoal: (dailyGoalSeconds) => set({ dailyGoalSeconds }),
      setDefaultFocusMinutes: (defaultFocusMinutes) => set({ defaultFocusMinutes }),
      setDemoMode: (demoMode) => set({ demoMode }),
    }),
    {
      name: 'gardiyan-settings-v1',
      storage: createJSONStorage(() => safeStorage),
      partialize: ({ hasOnboarded, theme, language, dailyGoalSeconds, defaultFocusMinutes, demoMode }) => ({
        hasOnboarded,
        theme,
        language,
        dailyGoalSeconds,
        defaultFocusMinutes,
        demoMode,
      }),
    },
  ),
);
