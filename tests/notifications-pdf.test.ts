import assert from 'node:assert/strict';
import { test } from 'node:test';

import { formatReminderTime, parseReminderTime } from '../src/features/notifications/reminderTime';
import { buildReportHtml } from '../src/features/reports/reportHtml';
import type { DayUsage } from '../src/features/usage/types';

const labels = {
  title: 'Rapor',
  period: 'Dönem',
  generated: 'Oluşturulma',
  total: 'Toplam',
  dailyAverage: 'Ortalama',
  goal: 'Hedef',
  days: 'Gün',
  app: 'Uygulama',
  duration: 'Süre',
  share: 'Pay',
  empty: 'Veri yok',
  footer: 'Cihazda üretildi',
};

const day = (date: string, apps: { id: string; name: string; seconds: number }[]): DayUsage => ({
  date,
  totalSeconds: apps.reduce((sum, app) => sum + app.seconds, 0),
  apps: apps.map((app) => ({
    appIdentifier: app.id,
    displayName: app.name,
    durationSeconds: app.seconds,
    category: 'other',
  })),
  hourlySeconds: new Array<number>(24).fill(0),
});

test('hatırlatma saati ayrıştırılır, geçersiz değer reddedilir', () => {
  assert.deepEqual(parseReminderTime('21:30'), { hour: 21, minute: 30 });
  assert.deepEqual(parseReminderTime(' 7:05 '), { hour: 7, minute: 5 });
  assert.equal(parseReminderTime('24:00'), null);
  assert.equal(parseReminderTime('12:60'), null);
  assert.equal(parseReminderTime('abc'), null);
  assert.equal(parseReminderTime(''), null);
});

test('hatırlatma saati iki haneli biçime getirilir', () => {
  assert.equal(formatReminderTime(7, 5), '07:05');
  assert.equal(formatReminderTime(21, 0), '21:00');
  assert.equal(formatReminderTime(30, 90), '23:59');
});

test('PDF raporu günleri ve uygulama toplamını içerir', () => {
  const html = buildReportHtml(
    [
      day('2026-11-30', [{ id: 'com.instagram', name: 'Instagram', seconds: 3600 }]),
      day('2026-12-01', [
        { id: 'com.instagram', name: 'Instagram', seconds: 1800 },
        { id: 'com.whatsapp', name: 'WhatsApp', seconds: 600 },
      ]),
    ],
    { goalSeconds: 7200, locale: 'tr', labels, generatedAt: new Date('2026-12-01T12:00:00Z') },
  );
  assert.ok(html.includes('2026-11-30'));
  assert.ok(html.includes('2026-12-01'));
  assert.ok(html.includes('Instagram'));
  assert.ok(html.includes('WhatsApp'));
  assert.ok(html.includes('Cihazda üretildi'));
});

test('boş raporda uydurma satır yok, açık bilgi var', () => {
  const html = buildReportHtml([], {
    goalSeconds: 7200,
    locale: 'tr',
    labels,
    generatedAt: new Date('2026-12-01T12:00:00Z'),
  });
  assert.ok(html.includes('Veri yok'));
  assert.ok(!html.includes('<tbody>'));
});

test('kullanıcı adı HTML kaçışından geçer', () => {
  const html = buildReportHtml([day('2026-12-01', [{ id: 'x', name: '<script>alert(1)</script>', seconds: 60 }])], {
    goalSeconds: 7200,
    locale: 'tr',
    labels,
    generatedAt: new Date('2026-12-01T12:00:00Z'),
  });
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('&lt;script&gt;'));
});
