import { formatDurationShort, type Locale } from '@/lib/format';

import { totalSeconds } from '@/features/usage/analytics';
import type { DayUsage } from '@/features/usage/types';

/**
 * Rapor HTML'i — saf fonksiyon, cihaz API'si kullanmaz ki testlerle
 * doğrulanabilsin. `pdf.ts` bunu PDF'e çevirir.
 */

const escapeHtml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export type PdfLabels = {
  title: string;
  period: string;
  generated: string;
  total: string;
  dailyAverage: string;
  goal: string;
  days: string;
  app: string;
  duration: string;
  share: string;
  empty: string;
  footer: string;
};

/** Raporun HTML gövdesi; saf fonksiyon, testlerle doğrulanır. */
export function buildReportHtml(
  days: readonly DayUsage[],
  options: { goalSeconds: number; locale: Locale; labels: PdfLabels; generatedAt: Date },
): string {
  const { goalSeconds, locale, labels, generatedAt } = options;
  const rows = days.filter((day) => totalSeconds(day) > 0);
  const total = rows.reduce((sum, day) => sum + totalSeconds(day), 0);
  const average = rows.length > 0 ? Math.round(total / rows.length) : 0;

  const perApp = new Map<string, { name: string; seconds: number }>();
  for (const day of rows) {
    for (const app of day.apps) {
      const current = perApp.get(app.appIdentifier) ?? { name: app.displayName, seconds: 0 };
      current.seconds += app.durationSeconds;
      perApp.set(app.appIdentifier, current);
    }
  }
  const appRows = [...perApp.values()].sort((a, b) => b.seconds - a.seconds).slice(0, 12);

  const dateLine = generatedAt.toLocaleDateString(locale === 'tr' ? 'tr-TR' : 'en-GB');
  const period = rows.length > 0 ? `${rows[0]?.date ?? ''} – ${rows[rows.length - 1]?.date ?? ''}` : '—';

  const dayRows = rows
    .map((day) => {
      const used = totalSeconds(day);
      const ratio = goalSeconds > 0 ? Math.round((used / goalSeconds) * 100) : 0;
      return `<tr><td>${escapeHtml(day.date)}</td><td>${escapeHtml(formatDurationShort(used, locale))}</td><td>${ratio}%</td></tr>`;
    })
    .join('');

  const appTable = appRows
    .map((app) => {
      const share = total > 0 ? Math.round((app.seconds / total) * 100) : 0;
      return `<tr><td>${escapeHtml(app.name)}</td><td>${escapeHtml(formatDurationShort(app.seconds, locale))}</td><td>${share}%</td></tr>`;
    })
    .join('');

  return `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8" />
<style>
  body { font-family: -apple-system, Roboto, sans-serif; color: #2A2622; padding: 28px; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  .meta { color: #6D6459; font-size: 12px; margin-bottom: 18px; }
  .stats { display: flex; gap: 16px; margin-bottom: 22px; }
  .stat { border: 1px solid #D9CFC0; border-radius: 10px; padding: 10px 14px; }
  .stat b { display: block; font-size: 18px; }
  .stat span { color: #6D6459; font-size: 11px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 18px; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid #E7DFD2; font-size: 12px; }
  th { color: #6D6459; font-weight: 600; }
  .empty { color: #6D6459; font-size: 13px; }
  footer { margin-top: 22px; color: #6D6459; font-size: 10px; }
</style>
</head>
<body>
  <h1>${escapeHtml(labels.title)}</h1>
  <div class="meta">${escapeHtml(labels.period)}: ${escapeHtml(period)} · ${escapeHtml(labels.generated)}: ${escapeHtml(dateLine)}</div>
  <div class="stats">
    <div class="stat"><b>${escapeHtml(formatDurationShort(total, locale))}</b><span>${escapeHtml(labels.total)}</span></div>
    <div class="stat"><b>${escapeHtml(formatDurationShort(average, locale))}</b><span>${escapeHtml(labels.dailyAverage)}</span></div>
    <div class="stat"><b>${escapeHtml(formatDurationShort(goalSeconds, locale))}</b><span>${escapeHtml(labels.goal)}</span></div>
  </div>
  ${
    rows.length === 0
      ? `<p class="empty">${escapeHtml(labels.empty)}</p>`
      : `<h2>${escapeHtml(labels.days)}</h2>
  <table><thead><tr><th>${escapeHtml(labels.days)}</th><th>${escapeHtml(labels.duration)}</th><th>%</th></tr></thead><tbody>${dayRows}</tbody></table>
  <h2>${escapeHtml(labels.app)}</h2>
  <table><thead><tr><th>${escapeHtml(labels.app)}</th><th>${escapeHtml(labels.duration)}</th><th>${escapeHtml(labels.share)}</th></tr></thead><tbody>${appTable}</tbody></table>`
  }
  <footer>${escapeHtml(labels.footer)}</footer>
</body>
</html>`;
}
