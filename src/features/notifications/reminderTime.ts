/**
 * Hatırlatma saatinin saf yardımcıları (React Native bağımlılığı yok).
 */

export const REMINDER_ID = 'gardiyan-daily-reminder';

export type ReminderTime = { hour: number; minute: number };

/** "21:30" → { hour: 21, minute: 30 }; geçersizse null. */
export function parseReminderTime(value: string): ReminderTime | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return null;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return { hour, minute };
}

export function formatReminderTime(hour: number, minute: number): string {
  const h = Math.min(23, Math.max(0, Math.floor(hour)));
  const m = Math.min(59, Math.max(0, Math.floor(minute)));
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
