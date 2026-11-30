import type { AppCategory, AppUsageEntry, DayUsage } from './types';

/** Saf hesaplama fonksiyonları — native ve React bağımlılığı yok, test edilebilir. */

export const CATEGORY_ORDER: AppCategory[] = [
  'social',
  'video',
  'messaging',
  'games',
  'productivity',
  'browser',
  'other',
];

export function totalSeconds(day: DayUsage | null | undefined): number {
  if (!day) return 0;
  return day.apps.reduce((sum, app) => sum + app.durationSeconds, 0);
}

export function topApps(day: DayUsage | null, limit = 5): AppUsageEntry[] {
  if (!day) return [];
  return [...day.apps].sort((a, b) => b.durationSeconds - a.durationSeconds).slice(0, limit);
}

export function byCategory(day: DayUsage | null): { category: AppCategory; seconds: number }[] {
  const map = new Map<AppCategory, number>();
  day?.apps.forEach((app) => {
    map.set(app.category, (map.get(app.category) ?? 0) + app.durationSeconds);
  });
  return CATEGORY_ORDER.filter((c) => (map.get(c) ?? 0) > 0).map((category) => ({
    category,
    seconds: map.get(category) ?? 0,
  }));
}

export function weeklyAverage(days: DayUsage[]): number {
  const withData = days.filter((d) => totalSeconds(d) > 0);
  if (withData.length === 0) return 0;
  return Math.round(withData.reduce((sum, d) => sum + totalSeconds(d), 0) / withData.length);
}

export function deltaVsPrevious(current: number, previous: number): { seconds: number; ratio: number } {
  const seconds = current - previous;
  const ratio = previous > 0 ? seconds / previous : 0;
  return { seconds, ratio };
}

/** Hedefin altında kalınan süre = kazanılan zaman. Hedef aşıldıysa 0. */
export function timeEarned(usedSeconds: number, goalSeconds: number): number {
  return Math.max(0, goalSeconds - usedSeconds);
}

/** Hedefin tutulduğu kesintisiz gün sayısı (bugünden geriye). */
export function currentStreak(days: DayUsage[], goalSeconds: number): number {
  let streak = 0;
  for (let i = days.length - 1; i >= 0; i -= 1) {
    const day = days[i];
    if (!day) break;
    const used = totalSeconds(day);
    if (used > 0 && used <= goalSeconds) streak += 1;
    else break;
  }
  return streak;
}

/** 24 saatlik diziyi 4 saatlik 6 dilime indirger (grafik için). */
export function hourlyBuckets(hourly: number[]): number[] {
  const buckets = new Array<number>(6).fill(0);
  for (let h = 0; h < 24; h += 1) {
    const bucket = Math.floor(h / 4);
    const value = hourly[h] ?? 0;
    buckets[bucket] = (buckets[bucket] ?? 0) + value;
  }
  return buckets;
}

/** Uygulama limiti doldu mu? Native taraf da aynı kuralı uygular. */
export function isLimitReached(usedSeconds: number, limitSeconds: number): boolean {
  return limitSeconds > 0 && usedSeconds >= limitSeconds;
}

export type WeekPoint = { key: string; label: string; seconds: number };

export function toWeekPoints(days: DayUsage[], labels: string[]): WeekPoint[] {
  return days.map((d, i) => ({ key: d.date, label: labels[i] ?? '', seconds: totalSeconds(d) }));
}
