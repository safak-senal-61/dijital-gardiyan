import assert from 'node:assert/strict';
import test from 'node:test';

import {
  byCategory,
  currentStreak,
  deltaVsPrevious,
  hourlyBuckets,
  isLimitReached,
  timeEarned,
  topApps,
  totalSeconds,
  weeklyAverage,
} from '../src/features/usage/analytics';
import type { DayUsage } from '../src/features/usage/types';

function day(date: string, apps: [string, number][], category: 'social' | 'video' = 'social'): DayUsage {
  return {
    date,
    totalSeconds: apps.reduce((s, [, v]) => s + v, 0),
    apps: apps.map(([appIdentifier, durationSeconds]) => ({
      appIdentifier,
      displayName: appIdentifier,
      durationSeconds,
      category,
    })),
    hourlySeconds: new Array(24).fill(0),
  };
}

test('toplam süre uygulamaların toplamına eşit', () => {
  const d = day('2026-11-30', [['ig', 600], ['tt', 400]]);
  assert.equal(totalSeconds(d), 1000);
});

test('en çok kullanılan uygulamalar sıralanır ve sınırlanır', () => {
  const d = day('2026-11-30', [['ig', 600], ['tt', 1200], ['yt', 300]]);
  const top = topApps(d, 2);
  assert.deepEqual(top.map((a) => a.appIdentifier), ['tt', 'ig']);
});

test('kategori toplamı doğru hesaplanır', () => {
  const d = day('2026-11-30', [['ig', 600], ['tt', 400]], 'video');
  const res = byCategory(d);
  assert.equal(res.length, 1);
  assert.equal(res[0]?.seconds, 1000);
});

test('haftalık ortalama boş günleri hesaba katmaz', () => {
  const days = [day('2026-11-29', [['a', 3600]]), day('2026-11-30', [['a', 1800]]), day('2026-12-01', [])];
  assert.equal(weeklyAverage(days), 2700);
});

test('düne göre fark ve oran', () => {
  const { seconds, ratio } = deltaVsPrevious(3600, 7200);
  assert.equal(seconds, -3600);
  assert.equal(ratio, -0.5);
});

test('kazanılan zaman hedef aşıldığında sıfırlanır', () => {
  assert.equal(timeEarned(3600, 14400), 10800);
  assert.equal(timeEarned(18000, 14400), 0);
});

test('seri yalnızca hedefin tutulduğu günlerde artar', () => {
  const goal = 14400;
  const days = [
    day('2026-11-26', [['a', 3600]]),
    day('2026-11-27', [['a', 3600]]),
    day('2026-11-28', [['a', 20000]]),
    day('2026-11-29', [['a', 3600]]),
    day('2026-11-30', [['a', 3600]]),
  ];
  assert.equal(currentStreak(days, goal), 2);
});

test('saatlik veri 6 dilime indirgenir', () => {
  const hourly = new Array(24).fill(60);
  assert.deepEqual(hourlyBuckets(hourly), [240, 240, 240, 240, 240, 240]);
});

test('limit kontrolü', () => {
  assert.equal(isLimitReached(1800, 1800), true);
  assert.equal(isLimitReached(1799, 1800), false);
  assert.equal(isLimitReached(1800, 0), false);
});
