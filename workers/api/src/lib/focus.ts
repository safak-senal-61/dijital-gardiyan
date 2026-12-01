/**
 * Odak oturumu kuralları.
 *
 * İstemci yalnızca "ne kadar süre odaklanmak istediğini" ve oturum bittiğinde
 * "gerçekte ne kadar sürdüğünü" bildirir. Sunucu, oturumun başlangıç zamanına
 * bakarak geçen gerçek zamandan uzun bir süreyi kabul etmez; böylece istemci
 * saniye uydurup XP kazanamaz.
 */

export const FOCUS_MIN_SECONDS = 60;
export const FOCUS_MAX_SECONDS = 4 * 60 * 60;
/** Saat farkı/eşitleme payı: bildirilen süre geçen zamandan en fazla bu kadar uzun olabilir. */
export const FOCUS_CLOCK_TOLERANCE_SECONDS = 120;

/** Tamamlanmış oturumun XP'si: dakika başına 1 XP, planlanan süreyi aşamaz. */
export function focusXp(plannedSeconds: number, actualSeconds: number): number {
  const planned = Math.min(FOCUS_MAX_SECONDS, Math.max(0, Math.floor(plannedSeconds)));
  const actual = Math.min(planned, Math.max(0, Math.floor(actualSeconds)));
  if (actual < FOCUS_MIN_SECONDS) return 0;
  return Math.floor(actual / 60);
}

export function isValidFocusDuration(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= FOCUS_MIN_SECONDS && value <= FOCUS_MAX_SECONDS;
}

export type FocusCheck = { ok: true } | { ok: false; reason: string; message: string };

/**
 * Oturum tamamlanabilir mi?
 * - actual, planlanandan uzun olamaz.
 * - actual, oturumun başlangıcından bu yana geçen gerçek zamandan uzun olamaz.
 */
export function checkFocusCompletion(
  startedAtIso: string,
  plannedSeconds: number,
  actualSeconds: number,
  nowMs: number,
): FocusCheck {
  const startedMs = Date.parse(startedAtIso);
  if (Number.isNaN(startedMs)) return { ok: false, reason: 'invalid_session', message: 'Oturum başlangıcı okunamadı' };
  if (!isValidFocusDuration(actualSeconds)) {
    return {
      ok: false,
      reason: 'invalid_duration',
      message: `Süre ${FOCUS_MIN_SECONDS}-${FOCUS_MAX_SECONDS} saniye arasında olmalı`,
    };
  }
  if (actualSeconds > plannedSeconds) {
    return { ok: false, reason: 'exceeds_plan', message: 'Gerçekleşen süre planlanan süreyi aşamaz' };
  }
  const elapsed = Math.floor((nowMs - startedMs) / 1000);
  if (actualSeconds > elapsed + FOCUS_CLOCK_TOLERANCE_SECONDS) {
    return {
      ok: false,
      reason: 'duration_exceeds_elapsed',
      message: 'Bildirilen süre oturumun gerçek geçen süresinden uzun',
    };
  }
  return { ok: true };
}

/** Gün listesinden (en yeniden en eskiye) kesintisiz hedef serisi. */
export function goalStreak(days: readonly { date: string; totalSeconds: number; goalSeconds: number }[]): number {
  const sorted = [...days].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  let streak = 0;
  let expected: string | null = null;
  for (const day of sorted) {
    if (day.totalSeconds > day.goalSeconds) break;
    if (expected === null) {
      streak = 1;
    } else if (day.date === expected) {
      streak += 1;
    } else {
      break;
    }
    const date = new Date(`${day.date}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - 1);
    expected = date.toISOString().slice(0, 10);
  }
  return streak;
}
