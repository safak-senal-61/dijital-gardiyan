import type { DayUsage } from '@/features/usage/types';

export type DailyUsageRow = {
  usage_date: string;
  total_seconds: number;
  goal_seconds: number;
  source: 'device';
};

/** Yerel gün kayıtlarını sunucu satırlarına çevirir; uydurma gün eklemez. */
export function toDailyUsageRows(days: readonly DayUsage[], goalSeconds: number): DailyUsageRow[] {
  return days
    .filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day.date) && day.totalSeconds >= 0)
    .map((day) => ({
      usage_date: day.date,
      total_seconds: Math.round(day.totalSeconds),
      goal_seconds: Math.round(goalSeconds),
      source: 'device' as const,
    }));
}
