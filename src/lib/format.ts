export type Locale = 'tr' | 'en';

const MINUTE = 60;
const HOUR = 3600;

/** "3 saat 24 dk" / "3 h 24 m" */
export function formatDuration(seconds: number, locale: Locale = 'tr'): string {
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / HOUR);
  const m = Math.round((total % HOUR) / MINUTE);
  if (h === 0 && m === 0) return locale === 'tr' ? '0 dk' : '0 m';
  if (h === 0) return locale === 'tr' ? `${m} dk` : `${m} m`;
  if (m === 0) return locale === 'tr' ? `${h} saat` : `${h} h`;
  return locale === 'tr' ? `${h} saat ${m} dk` : `${h} h ${m} m`;
}

/** Grafik etiketi için kısa biçim: "3s 24d" / "3h 24m" */
export function formatDurationShort(seconds: number, locale: Locale = 'tr'): string {
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / HOUR);
  const m = Math.round((total % HOUR) / MINUTE);
  const hs = locale === 'tr' ? 's' : 'h';
  const ms = locale === 'tr' ? 'd' : 'm';
  if (h === 0) return `${m}${ms}`;
  if (m === 0) return `${h}${hs}`;
  return `${h}${hs} ${m}${ms}`;
}

export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / HOUR);
  const m = Math.floor((total % HOUR) / MINUTE);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** Yerel saat diliminde YYYY-MM-DD üretir (UTC'ye çevirme yok). */
export function localDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function percent(value: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(1, value / total));
}

export function formatNumber(value: number, locale: Locale = 'tr'): string {
  return new Intl.NumberFormat(locale === 'tr' ? 'tr-TR' : 'en-US').format(value);
}
