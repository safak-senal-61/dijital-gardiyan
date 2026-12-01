import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  earnedWeeklyGoal,
  isWeekComplete,
  previousWeekStart,
  summarizeWeek,
} from '../workers/api/src/lib/weekly';

const WEEK = '2026-11-23'; // pazartesi

const d = (date: string, seconds: number, goal = 7200) => ({
  usage_date: date,
  total_seconds: seconds,
  goal_seconds: goal,
});

test('haftalık özet yalnızca haftanın günlerini sayar', () => {
  const summary = summarizeWeek(
    [d('2026-11-22', 9999), d('2026-11-23', 1000), d('2026-11-24', 2000), d('2026-11-30', 5000)],
    WEEK,
  );
  assert.equal(summary.weekStart, '2026-11-23');
  assert.equal(summary.weekEnd, '2026-11-30');
  assert.equal(summary.daysTracked, 2);
  assert.equal(summary.totalSeconds, 3000);
  assert.equal(summary.averageSeconds, 1500);
});

test('hedef tutulan gün sayısı doğru hesaplanır', () => {
  const summary = summarizeWeek([d('2026-11-23', 1000), d('2026-11-24', 9000), d('2026-11-25', 7200)], WEEK);
  assert.equal(summary.daysTracked, 3);
  assert.equal(summary.daysGoalMet, 2); // 7200 hedefi tutar (<= eşitlik dahil)
});

test('en iyi ve en kötü gün gerçek veriden seçilir', () => {
  const summary = summarizeWeek([d('2026-11-23', 5000), d('2026-11-24', 1000), d('2026-11-25', 9000)], WEEK);
  assert.deepEqual(summary.bestDay, { date: '2026-11-24', totalSeconds: 1000 });
  assert.deepEqual(summary.worstDay, { date: '2026-11-25', totalSeconds: 9000 });
});

test('önceki hafta %10 iyileşme varsa improved olur', () => {
  const previous = [d('2026-11-16', 4000), d('2026-11-17', 4000)];
  const same = summarizeWeek([d('2026-11-23', 4000), d('2026-11-24', 4000)], WEEK, previous);
  assert.equal(same.improved, false);

  const better = summarizeWeek([d('2026-11-23', 3000), d('2026-11-24', 3000)], WEEK, previous);
  assert.equal(better.improved, true);
});

test('boş hafta sıfır döner, uydurma gün üretmez', () => {
  const summary = summarizeWeek([], WEEK);
  assert.equal(summary.daysTracked, 0);
  assert.equal(summary.totalSeconds, 0);
  assert.equal(summary.score, 0);
  assert.equal(summary.bestDay, null);
  assert.equal(summary.worstDay, null);
});

test('haftalık XP yalnızca 5 gün ölçüm ve 5 gün hedefte verilir', () => {
  const fourDays = summarizeWeek(
    [d('2026-11-23', 1000), d('2026-11-24', 1000), d('2026-11-25', 1000), d('2026-11-26', 1000)],
    WEEK,
  );
  assert.equal(earnedWeeklyGoal(fourDays), false);

  const sixDays = summarizeWeek(
    [23, 24, 25, 26, 27, 28].map((day) => d(`2026-11-${day}`, 1000)),
    WEEK,
  );
  assert.equal(sixDays.daysGoalMet, 6);
  assert.equal(earnedWeeklyGoal(sixDays), true);
});

test('aynı hafta için tekrar hesap aynı sonucu verir (cron tekrarı)', () => {
  const days = [d('2026-11-23', 1234), d('2026-11-25', 4321)];
  assert.deepEqual(summarizeWeek(days, WEEK), summarizeWeek(days, WEEK));
});

test('hafta tamamlanma ve önceki hafta hesabı', () => {
  assert.equal(isWeekComplete('2026-11-23', '2026-11-29'), false);
  assert.equal(isWeekComplete('2026-11-23', '2026-11-30'), true);
  assert.equal(previousWeekStart('2026-11-23'), '2026-11-16');
  assert.equal(previousWeekStart('2026-03-02'), '2026-02-23');
});
