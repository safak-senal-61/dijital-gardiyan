/**
 * Haftalık özet hesabı. Saf fonksiyonlar: D1'e bağlı değil, testlerle
 * doğrulanır. Cron görevi ve `GET /v1/summary/weekly` aynı hesabı kullanır,
 * böylece istemci ile sunucu farklı sayı üretmez.
 */

import { weekStartOf, weeklyScore, type WeeklyScore } from './xp';

export type WeeklyDay = {
  usage_date: string;
  total_seconds: number;
  goal_seconds: number;
};

export type WeeklySummary = {
  weekStart: string;
  /** Hariç bitiş: hafta başlangıcı + 7 gün (YYYY-MM-DD). */
  weekEnd: string;
  daysTracked: number;
  daysGoalMet: number;
  totalSeconds: number;
  averageSeconds: number;
  goalSeconds: number;
  bestDay: { date: string; totalSeconds: number } | null;
  worstDay: { date: string; totalSeconds: number } | null;
  /** Önceki haftaya göre en az %10 daha az kullanım. */
  improved: boolean;
  score: number;
  parts: WeeklyScore['parts'];
};

export const addDays = (dateIso: string, days: number): string =>
  new Date(Date.parse(`${dateIso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** Haftalık XP eşiği: en az 5 gün ölçüm ve bu günlerin en az 5'inde hedef tutulmuş. */
export const WEEKLY_GOAL_MIN_DAYS = 5;

export function isWeekComplete(weekStart: string, todayIso: string): boolean {
  return addDays(weekStart, 7) <= todayIso;
}

export function previousWeekStart(weekStart: string): string {
  return addDays(weekStart, -7);
}

/** Verilen haftanın özeti; aralık dışındaki günler yok sayılır. */
export function summarizeWeek(days: readonly WeeklyDay[], weekStart: string, previous?: readonly WeeklyDay[]): WeeklySummary {
  const start = weekStartOf(weekStart);
  const end = addDays(start, 7);
  const inRange = days
    .filter((day) => day.usage_date >= start && day.usage_date < end)
    .slice()
    .sort((a, b) => a.usage_date.localeCompare(b.usage_date));

  const totalSeconds = inRange.reduce((sum, day) => sum + Math.max(0, day.total_seconds), 0);
  const daysTracked = inRange.length;
  const daysGoalMet = inRange.filter((day) => day.total_seconds <= day.goal_seconds).length;
  const goalSeconds =
    daysTracked === 0
      ? 0
      : Math.round(inRange.reduce((sum, day) => sum + Math.max(0, day.goal_seconds), 0) / daysTracked);

  const sorted = inRange.slice().sort((a, b) => a.total_seconds - b.total_seconds);
  const best = sorted[0];
  const worst = sorted[sorted.length - 1];

  const prevInRange = (previous ?? []).filter((day) => day.usage_date >= previousWeekStart(start) && day.usage_date < start);
  const prevTotal = prevInRange.reduce((sum, day) => sum + Math.max(0, day.total_seconds), 0);
  const prevAverage = prevInRange.length > 0 ? prevTotal / prevInRange.length : 0;
  const average = daysTracked > 0 ? totalSeconds / daysTracked : 0;
  const improved = prevInRange.length > 0 && daysTracked > 0 && average <= prevAverage * 0.9;

  const scored = weeklyScore({
    daysTracked,
    daysGoalMet,
    // Sunucuda doğrulanmış odak/task verisi yoksa 0 sayılır; uydurulmaz.
    focusMinutes: 0,
    tasksDone: 0,
    improved,
  });

  return {
    weekStart: start,
    weekEnd: end,
    daysTracked,
    daysGoalMet,
    totalSeconds,
    averageSeconds: Math.round(average),
    goalSeconds,
    bestDay: best ? { date: best.usage_date, totalSeconds: best.total_seconds } : null,
    worstDay: worst ? { date: worst.usage_date, totalSeconds: worst.total_seconds } : null,
    improved,
    score: scored.score,
    parts: scored.parts,
  };
}

/** Haftalık hedef XP'si hak edildi mi? */
export function earnedWeeklyGoal(summary: WeeklySummary): boolean {
  return summary.daysGoalMet >= WEEKLY_GOAL_MIN_DAYS && summary.daysTracked >= WEEKLY_GOAL_MIN_DAYS;
}
