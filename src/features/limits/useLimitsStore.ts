import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { safeStorage } from '@/store/safeStorage';

export type AppLimit = {
  appIdentifier: string;
  displayName: string;
  dailyLimitSeconds: number;
  scheduleStart: string | null;
  scheduleEnd: string | null;
  weekdays: number[];
  lockDuringFocus: boolean;
  enabled: boolean;
};

type LimitsState = {
  limits: AppLimit[];
  upsert: (limit: AppLimit) => void;
  remove: (appIdentifier: string) => void;
  toggle: (appIdentifier: string) => void;
  /** Sunucudan gelen limitleri yerel listeyle birleştirir (sunucu kazanır). */
  merge: (incoming: AppLimit[]) => void;
};

export const useLimitsStore = create<LimitsState>()(
  persist(
    (set) => ({
      limits: [],
      upsert: (limit) =>
        set((s) => ({
          limits: [...s.limits.filter((l) => l.appIdentifier !== limit.appIdentifier), limit],
        })),
      remove: (appIdentifier) => set((s) => ({ limits: s.limits.filter((l) => l.appIdentifier !== appIdentifier) })),
      toggle: (appIdentifier) =>
        set((s) => ({
          limits: s.limits.map((l) => (l.appIdentifier === appIdentifier ? { ...l, enabled: !l.enabled } : l)),
        })),
      merge: (incoming) =>
        set((s) => {
          const remote = new Map(incoming.map((limit) => [limit.appIdentifier, limit]));
          const extras = s.limits.filter((limit) => !remote.has(limit.appIdentifier));
          return { limits: [...incoming, ...extras] };
        }),
    }),
    { name: 'gardiyan-limits-v1', storage: createJSONStorage(() => safeStorage) },
  ),
);
