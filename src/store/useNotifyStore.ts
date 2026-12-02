import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { safeStorage } from '@/store/safeStorage';

/**
 * Uygulama içi "bildirimleri aç" hatırlatmasının sıklığını tutar.
 * Bildirim izni engelliyse kullanıcıyı boğmadan ama düzenli olarak
 * hatırlatmak için: her gösterimde sıradaki metne geçilir.
 */
type NotifyState = {
  nudgeLastShownAt: number;
  nudgeCount: number;
  nudgeMutedUntil: number;
  markNudgeShown: () => void;
  snoozeNudge: (ms: number) => void;
  unmuteNudge: () => void;
};

export const NUDGE_COOLDOWN_MS = 90 * 60 * 1000; // en fazla 1,5 saatte bir
export const NUDGE_SNOOZE_MS = 3 * 60 * 60 * 1000;
export const NUDGE_MUTE_MS = 7 * 24 * 60 * 60 * 1000;

export const useNotifyStore = create<NotifyState>()(
  persist(
    (set, get) => ({
      nudgeLastShownAt: 0,
      nudgeCount: 0,
      nudgeMutedUntil: 0,
      markNudgeShown: () => set({ nudgeLastShownAt: Date.now(), nudgeCount: get().nudgeCount + 1 }),
      snoozeNudge: (ms) => set({ nudgeMutedUntil: Date.now() + ms }),
      unmuteNudge: () => set({ nudgeMutedUntil: 0, nudgeLastShownAt: 0 }),
    }),
    {
      name: 'gardiyan-notify-v1',
      storage: createJSONStorage(() => safeStorage),
      partialize: ({ nudgeLastShownAt, nudgeCount, nudgeMutedUntil }) => ({
        nudgeLastShownAt,
        nudgeCount,
        nudgeMutedUntil,
      }),
    },
  ),
);
