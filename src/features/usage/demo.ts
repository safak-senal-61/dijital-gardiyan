import type { AppCategory, DayUsage } from './types';

/**
 * Geliştirme/önizleme verisi. Ekranlarda her zaman "demo" etiketiyle gösterilir;
 * gerçek kullanıcı akışında bu dosya kullanılmaz.
 */

type SeedApp = { id: string; name: string; category: AppCategory; share: number };

const seedApps: SeedApp[] = [
  { id: 'com.instagram.android', name: 'Instagram', category: 'social', share: 0.34 },
  { id: 'com.zhiliaoapp.musically', name: 'TikTok', category: 'video', share: 0.22 },
  { id: 'com.google.android.youtube', name: 'YouTube', category: 'video', share: 0.17 },
  { id: 'com.twitter.android', name: 'X', category: 'social', share: 0.1 },
  { id: 'com.whatsapp', name: 'WhatsApp', category: 'messaging', share: 0.09 },
  { id: 'com.spotify.music', name: 'Spotify', category: 'other', share: 0.08 },
];

const dayTotals = [4.35, 3.9, 4.7, 3.1, 4.05, 3.45, 3.4]; // saat, Pazartesi→Pazar

function dateKeyOffset(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildDay(daysAgo: number, totalHours: number, jitterSeed: number): DayUsage {
  const totalSeconds = Math.round(totalHours * 3600);
  const apps = seedApps.map((app, index) => {
    const wobble = 1 + Math.sin((daysAgo + 1) * 1.7 + index + jitterSeed) * 0.12;
    return {
      appIdentifier: app.id,
      displayName: app.name,
      category: app.category,
      durationSeconds: Math.round(totalSeconds * app.share * wobble),
    };
  });

  const hourlySeconds = new Array<number>(24).fill(0);
  const weights = [
    0.1, 0.05, 0.02, 0.01, 0.01, 0.02, 0.05, 0.15, 0.3, 0.5, 0.7, 0.8, 1.0, 0.9, 0.85, 0.8, 0.75, 0.9, 1.1, 1.2, 1.15, 1.0, 0.7, 0.35,
  ];
  const weightSum = weights.reduce((a, b) => a + b, 0);
  weights.forEach((w, h) => {
    hourlySeconds[h] = Math.round((totalSeconds * w) / weightSum);
  });

  return {
    date: dateKeyOffset(daysAgo),
    totalSeconds: apps.reduce((sum, a) => sum + a.durationSeconds, 0),
    apps,
    hourlySeconds,
  };
}

export function getDemoWeek(): DayUsage[] {
  return dayTotals.map((hours, i) => buildDay(dayTotals.length - 1 - i, hours, 0));
}

export function getDemoToday(): DayUsage {
  return buildDay(0, dayTotals[6] ?? 3.4, 0);
}
