import type { DayUsage } from './types';

const pad = (value: number) => String(value).padStart(2, '0');

const escapeCell = (value: string | number) => {
  const text = String(value);
  return /[",\n;]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/**
 * Kullanım verisini CSV'ye çevirir. Yalnızca elde olan günler yazılır;
 * eksik gün veya tahmini değer eklenmez.
 *
 * Sütunlar: tarih, toplam saniye, toplam saat, hedef saniye, hedefe uyum,
 * uygulama adı, paket adı, kategori, saniye.
 */
export function buildUsageCsv(days: DayUsage[], goalSeconds: number, locale: 'tr' | 'en' = 'tr'): string {
  const header =
    locale === 'tr'
      ? ['tarih', 'toplam_saniye', 'toplam_saat', 'hedef_saniye', 'hedefe_uyum', 'uygulama', 'paket', 'kategori', 'saniye']
      : ['date', 'total_seconds', 'total_hours', 'goal_seconds', 'within_goal', 'app', 'package', 'category', 'seconds'];

  const rows: string[] = [header.join(',')];
  // CSV makine tarafından okunur; ondalık ayırıcı her zaman nokta.
  const decimal = (n: number) => n.toFixed(2);

  for (const day of days) {
    if (day.apps.length === 0) {
      rows.push(
        [day.date, day.totalSeconds, decimal(day.totalSeconds / 3600), goalSeconds, day.totalSeconds <= goalSeconds ? 'yes' : 'no', '', '', '', '']
          .map(escapeCell)
          .join(','),
      );
      continue;
    }
    for (const app of day.apps) {
      rows.push(
        [
          day.date,
          day.totalSeconds,
          decimal(day.totalSeconds / 3600),
          goalSeconds,
          day.totalSeconds <= goalSeconds ? 'yes' : 'no',
          app.displayName,
          app.appIdentifier,
          app.category,
          app.durationSeconds,
        ]
          .map(escapeCell)
          .join(','),
      );
    }
  }

  // Excel'in Türkçe yerel ayarda UTF-8'i doğru açması için BOM.
  return `\uFEFF${rows.join('\r\n')}`;
}

