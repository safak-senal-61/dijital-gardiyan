import type { AppLimit } from './useLimitsStore';

/** Yerel limit ile sunucu (D1) biçimi arasındaki saf dönüşümler. */

export type ApiLimitShape = {
  appIdentifier: string;
  appDisplayName: string;
  dailyLimitSeconds: number;
  enabled: boolean;
  schedule: { days?: number[]; start?: string; end?: string };
};

export const toApiLimit = (limit: AppLimit): ApiLimitShape => ({
  appIdentifier: limit.appIdentifier,
  appDisplayName: limit.displayName,
  dailyLimitSeconds: limit.dailyLimitSeconds,
  enabled: limit.enabled,
  schedule: {
    days: limit.weekdays,
    ...(limit.scheduleStart ? { start: limit.scheduleStart } : {}),
    ...(limit.scheduleEnd ? { end: limit.scheduleEnd } : {}),
  },
});

export const fromApiLimit = (limit: ApiLimitShape): AppLimit => ({
  appIdentifier: limit.appIdentifier,
  displayName: limit.appDisplayName,
  dailyLimitSeconds: limit.dailyLimitSeconds,
  scheduleStart: limit.schedule?.start ?? null,
  scheduleEnd: limit.schedule?.end ?? null,
  weekdays: limit.schedule?.days?.length ? limit.schedule.days : [1, 2, 3, 4, 5, 6, 7],
  lockDuringFocus: true,
  enabled: limit.enabled,
});
