/**
 * XP ve sıralama kuralları. İstemcideki `src/features/gamification/level.ts`
 * ile aynı sabitleri kullanır; `tests/api-scoring.test.ts` iki tarafın
 * ayrışmadığını doğrular.
 */

export const XP_PER_LEVEL = 250;
export const MAX_LEVEL = 50;

/** Sunucunun verdiği XP miktarları. İstemci hiçbir zaman miktar göndermez. */
export const XP_REWARDS = {
  goalMet: 25,
  allDayUnderHalf: 15,
  /** Haftayı en az 5 gün hedefle kapatmak (cron verir). */
  weekGoal: 60,
} as const;

export type LevelInfo = { level: number; remaining: number; progress: number; isMax: boolean };

export function levelFromXp(totalXp: number): LevelInfo {
  const safe = Number.isFinite(totalXp) && totalXp > 0 ? Math.floor(totalXp) : 0;
  const level = Math.min(MAX_LEVEL, Math.floor(safe / XP_PER_LEVEL) + 1);
  const isMax = level >= MAX_LEVEL;
  const remaining = isMax ? 0 : XP_PER_LEVEL - (safe % XP_PER_LEVEL);
  const progress = isMax ? 1 : (safe % XP_PER_LEVEL) / XP_PER_LEVEL;
  return { level, remaining, progress, isMax };
}

export type WeeklyInput = {
  /** Ölçüm yapılan gün sayısı (0–7). */
  daysTracked: number;
  /** Hedefin tutulduğu gün sayısı. */
  daysGoalMet: number;
  /** Sunucuda doğrulanmış odak dakikası (şu an 0: istemci beyanı kabul edilmez). */
  focusMinutes: number;
  /** Sunucuda doğrulanmış tamamlanmış görev sayısı (`lib/tasks.ts`). */
  tasksDone: number;
  /** Geçen haftaya göre iyileşme var mı (en az %10 daha az kullanım). */
  improved: boolean;
};

export type WeeklyScore = {
  score: number;
  parts: { goals: number; focus: number; tasks: number; improvement: number };
};

const clamp01 = (value: number): number => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));

/**
 * Haftalık puan: hedef %40, odak %30, görev %20, gelişim %10.
 * Puan asla yalnızca "az ekran süresi" üzerinden verilmez.
 */
export function weeklyScore(input: WeeklyInput): WeeklyScore {
  const tracked = Math.max(0, Math.min(7, Math.floor(input.daysTracked)));
  const goals = tracked === 0 ? 0 : 40 * clamp01(input.daysGoalMet / tracked);
  const focus = 30 * clamp01(input.focusMinutes / (7 * 60));
  const tasks = 20 * clamp01(input.tasksDone / 14);
  const improvement = input.improved ? 10 : 0;
  const parts = {
    goals: Math.round(goals * 10) / 10,
    focus: Math.round(focus * 10) / 10,
    tasks: Math.round(tasks * 10) / 10,
    improvement,
  };
  return { score: Math.round((parts.goals + parts.focus + parts.tasks + parts.improvement) * 10) / 10, parts };
}

/** ISO tarih (YYYY-MM-DD) doğrulaması; takvimde var olmayan günü reddeder. */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);
}

export function weekStartOf(dateIso: string): string {
  const date = new Date(`${dateIso}T00:00:00Z`);
  const weekday = (date.getUTCDay() + 6) % 7; // pazartesi = 0
  date.setUTCDate(date.getUTCDate() - weekday);
  return date.toISOString().slice(0, 10);
}
