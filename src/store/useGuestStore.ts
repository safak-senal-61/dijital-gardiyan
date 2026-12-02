import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { safeStorage } from '@/store/safeStorage';

/**
 * Misafir (giriş yapmamış) kullanıcıya gösterilen nazik hatırlatmaların
 * sıklığını tutar. Amaç kullanıcıyı boğmamak: üst şerit 12 saatte bir,
 * açılır pencere en fazla 3 günde bir gösterilir.
 */
type GuestState = {
  bannerDismissedAt: number;
  promptLastShownAt: number;
  promptMuted: boolean;
  dismissBanner: () => void;
  markPromptShown: () => void;
  mutePrompt: () => void;
  resetPrompt: () => void;
};

export const BANNER_COOLDOWN_MS = 12 * 60 * 60 * 1000;
export const PROMPT_COOLDOWN_MS = 3 * 24 * 60 * 60 * 1000;

export const useGuestStore = create<GuestState>()(
  persist(
    (set) => ({
      bannerDismissedAt: 0,
      promptLastShownAt: 0,
      promptMuted: false,
      dismissBanner: () => set({ bannerDismissedAt: Date.now() }),
      markPromptShown: () => set({ promptLastShownAt: Date.now() }),
      mutePrompt: () => set({ promptMuted: true }),
      resetPrompt: () => set({ promptMuted: false, promptLastShownAt: 0 }),
    }),
    {
      name: 'gardiyan-guest-v1',
      storage: createJSONStorage(() => safeStorage),
      partialize: ({ bannerDismissedAt, promptLastShownAt, promptMuted }) => ({
        bannerDismissedAt,
        promptLastShownAt,
        promptMuted,
      }),
    },
  ),
);
