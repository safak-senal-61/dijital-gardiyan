import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ACHIEVEMENTS, unlockedCodes } from '../workers/api/src/lib/achievements';
import { challengeScore, rankStandings, validateChallenge } from '../workers/api/src/lib/challenges';
import { checkFocusCompletion, focusXp, goalStreak, isValidFocusDuration } from '../workers/api/src/lib/focus';

const startedAt = '2026-11-30T10:00:00.000Z';
const at = (offsetSeconds: number) => Date.parse(startedAt) + offsetSeconds * 1000;

test('odak XP dakika başına birdir ve planı aşamaz', () => {
  assert.equal(focusXp(1500, 1500), 25);
  assert.equal(focusXp(1500, 600), 10);
  assert.equal(focusXp(1500, 9000), 25);
  assert.equal(focusXp(1500, 30), 0);
});

test('geçersiz odak süreleri reddedilir', () => {
  assert.equal(isValidFocusDuration(30), false);
  assert.equal(isValidFocusDuration(60), true);
  assert.equal(isValidFocusDuration(5 * 3600), false);
  assert.equal(isValidFocusDuration('600'), false);
});

test('geçen zamandan uzun bildirilen oturum tamamlanamaz', () => {
  const early = checkFocusCompletion(startedAt, 1500, 1500, at(300));
  assert.equal(early.ok, false);
  assert.equal(early.ok === false ? early.reason : '', 'duration_exceeds_elapsed');

  const honest = checkFocusCompletion(startedAt, 1500, 1500, at(1505));
  assert.equal(honest.ok, true);

  const overPlan = checkFocusCompletion(startedAt, 1500, 1800, at(1900));
  assert.equal(overPlan.ok, false);
  assert.equal(overPlan.ok === false ? overPlan.reason : '', 'exceeds_plan');

  // 120 saniyelik saat payı kadar erken kapanış kabul edilir.
  const tolerance = checkFocusCompletion(startedAt, 1500, 1500, at(1400));
  assert.equal(tolerance.ok, true);
  const beyondTolerance = checkFocusCompletion(startedAt, 1500, 1500, at(1300));
  assert.equal(beyondTolerance.ok, false);
});

test('hedef serisi kesintide durur', () => {
  const days = [
    { date: '2026-11-30', totalSeconds: 100, goalSeconds: 200 },
    { date: '2026-11-29', totalSeconds: 100, goalSeconds: 200 },
    { date: '2026-11-28', totalSeconds: 100, goalSeconds: 200 },
    { date: '2026-11-27', totalSeconds: 300, goalSeconds: 200 },
  ];
  assert.equal(goalStreak(days), 3);
  assert.equal(goalStreak([]), 0);
});

test('yarışma puanı hedef, odak ve görevden oluşur', () => {
  const perfect = challengeScore({ daysTracked: 7, daysGoalMet: 7, focusMinutes: 420, tasksDone: 14 });
  assert.equal(perfect.score, 100);
  const empty = challengeScore({ daysTracked: 0, daysGoalMet: 0, focusMinutes: 0, tasksDone: 0 });
  assert.equal(empty.score, 0);
  const half = challengeScore({ daysTracked: 4, daysGoalMet: 2, focusMinutes: 0, tasksDone: 0 });
  assert.equal(half.parts.goals, 25);
});

test('sıralamada eşit puan aynı sırayı alır', () => {
  const ranked = rankStandings([
    { userId: 'a', username: 'ada', displayName: 'Ada', score: 50, daysTracked: 5, daysGoalMet: 3, focusMinutes: 60 },
    { userId: 'b', username: 'bora', displayName: 'Bora', score: 70, daysTracked: 5, daysGoalMet: 5, focusMinutes: 30 },
    { userId: 'c', username: 'cem', displayName: 'Cem', score: 50, daysTracked: 5, daysGoalMet: 3, focusMinutes: 60 },
  ]);
  assert.deepEqual(
    ranked.map((entry) => [entry.username, entry.rank]),
    [
      ['bora', 1],
      ['ada', 2],
      ['cem', 2],
    ],
  );
});

test('yarışma tarihleri doğrulanır', () => {
  const base = { title: 'Haftalık denge', description: '', startDate: '2026-12-01', endDate: '2026-12-08' };
  assert.equal(validateChallenge(base, '2026-12-01').ok, true);
  assert.equal(validateChallenge({ ...base, endDate: '2026-11-30' }, '2026-12-01').ok, false);
  assert.equal(validateChallenge({ ...base, endDate: '2027-06-01' }, '2026-12-01').ok, false);
  assert.equal(validateChallenge({ ...base, startDate: '2027-03-01', endDate: '2027-03-08' }, '2026-12-01').ok, false);
  assert.equal(validateChallenge({ ...base, title: 'ab', endDate: '2026-12-02' }, '2026-12-01').ok, false);
});

test('başarımlar sunucu metrikleriyle açılır', () => {
  assert.deepEqual(unlockedCodes({ goalDays: 0, streak: 0, focusSessions: 0, focusMinutes: 0 }), []);
  assert.deepEqual(unlockedCodes({ goalDays: 1, streak: 1, focusSessions: 0, focusMinutes: 0 }), ['first_step']);
  const week = unlockedCodes({ goalDays: 8, streak: 7, focusSessions: 12, focusMinutes: 6200 });
  assert.ok(week.includes('streak_7'));
  assert.ok(week.includes('focus_master'));
  assert.ok(week.includes('focus_100h'));
  assert.equal(new Set(ACHIEVEMENTS.map((a) => a.code)).size, ACHIEVEMENTS.length);
});
