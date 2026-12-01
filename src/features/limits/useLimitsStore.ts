import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { syncBlockingRules } from '@/features/usage/usageModule';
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
        set((s) => {
          const limits = [...s.limits.filter((l) => l.appIdentifier !== limit.appIdentifier), limit];
          void syncBlockingRules(limits).catch(() => {});
          return { limits };
        }),
      remove: (appIdentifier) =>
        set((s) => {
          const limits = s.limits.filter((l) => l.appIdentifier !== appIdentifier);
          void syncBlockingRules(limits).catch(() => {});
          return { limits };
        }),
      toggle: (appIdentifier) =>
        set((s) => {
          const limits = s.limits.map((l) => (l.appIdentifier === appIdentifier ? { ...l, enabled: !l.enabled } : l));
          void syncBlockingRules(limits).catch(() => {});
          return { limits };
        }),
      merge: (incoming) =>
        set((s) => {
          const remote = new Map(incoming.map((limit) => [limit.appIdentifier, limit]));
          const extras = s.limits.filter((limit) => !remote.has(limit.appIdentifier));
          const limits = [...incoming, ...extras];
          void syncBlockingRules(limits).catch(() => {});
          return { limits };
        }),
    }),
    { name: 'gardiyan-limits-v1', storage: createJSONStorage(() => safeStorage) },
  ),
);
