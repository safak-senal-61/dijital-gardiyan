import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildUsageCsv } from '../src/features/usage/csv';
import type { DayUsage } from '../src/features/usage/types';

const day = (date: string, apps: { name: string; seconds: number }[]): DayUsage => ({
  date,
  totalSeconds: apps.reduce((s, a) => s + a.seconds, 0),
  apps: apps.map((a) => ({
    appIdentifier: `com.example.${a.name.toLowerCase()}`,
    displayName: a.name,
    durationSeconds: a.seconds,
    category: 'social' as const,
  })),
  hourlySeconds: new Array(24).fill(0) as number[],
});

test('csv: başlık ve BOM var', () => {
  const csv = buildUsageCsv([day('2026-11-30', [{ name: 'Instagram', seconds: 600 }])], 14400, 'tr');
  assert.ok(csv.startsWith('\uFEFF'));
  assert.equal(csv.split('\r\n')[0], '\uFEFFtarih,toplam_saniye,toplam_saat,hedef_saniye,hedefe_uyum,uygulama,paket,kategori,saniye');
});

test('csv: her uygulama için satır üretir, gün toplamı tekrar eder', () => {
  const csv = buildUsageCsv([day('2026-11-30', [{ name: 'Instagram', seconds: 600 }, { name: 'TikTok', seconds: 300 }])], 3600, 'tr');
  const rows = csv.split('\r\n').slice(1);
  assert.equal(rows.length, 2);
  assert.ok(rows[0]?.includes('Instagram'));
  assert.ok(rows[1]?.includes('TikTok'));
  assert.ok(rows[0]?.startsWith('2026-11-30,900,0.25,3600,yes'));
});

test('csv: hedefe uyum ve virgüllü alan kaçışı', () => {
  const csv = buildUsageCsv([day('2026-11-30', [{ name: 'X, eski Twitter', seconds: 9000 }])], 3600, 'en');
  const row = csv.split('\r\n')[1] ?? '';
  assert.ok(row.includes('no'));
  assert.ok(row.includes('"X, eski Twitter"'));
});

test('csv: uygulaması olmayan gün boş uygulama alanlarıyla yazılır', () => {
  const csv = buildUsageCsv([{ ...day('2026-11-29', []), totalSeconds: 0 }], 3600, 'tr');
  const row = csv.split('\r\n')[1] ?? '';
  assert.equal(row, '2026-11-29,0,0.00,3600,yes,,,,');
});
