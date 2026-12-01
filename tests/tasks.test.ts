import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TASK_CATALOG, completedTaskCount, isTaskDone, taskProgress } from '../workers/api/src/lib/tasks';

const base = {
  focusMinutes: 0,
  longestSessionMinutes: 0,
  goalDays: 0,
  trackedDays: 0,
  windowDays: 7,
};

test('hiç veri yoksa hiçbir görev tamamlanmaz', () => {
  assert.equal(completedTaskCount(base), 0);
  assert.equal(taskProgress(base).every((task) => !task.done), true);
});

test('odak dakikası eşikleri gerçek süreye göre değerlendirilir', () => {
  assert.equal(isTaskDone('focus_25', { ...base, focusMinutes: 24 }), false);
  assert.equal(isTaskDone('focus_25', { ...base, focusMinutes: 25 }), true);
  assert.equal(isTaskDone('focus_120', { ...base, focusMinutes: 119 }), false);
  assert.equal(isTaskDone('focus_120', { ...base, focusMinutes: 120 }), true);
});

test('derin oturum en uzun tek oturumdan ölçülür, toplamdan değil', () => {
  const many = { ...base, focusMinutes: 200, longestSessionMinutes: 30 };
  assert.equal(isTaskDone('deep_45', many), false);
  assert.equal(isTaskDone('deep_45', { ...many, longestSessionMinutes: 45 }), true);
});

test('hedef günü görevleri hedef tutulan günleri sayar', () => {
  assert.equal(isTaskDone('goal_3', { ...base, trackedDays: 5, goalDays: 2 }), false);
  assert.equal(isTaskDone('goal_3', { ...base, trackedDays: 5, goalDays: 3 }), true);
});

test('"tüm günler hedefte" en az 3 ölçüm günü ister', () => {
  assert.equal(isTaskDone('goal_all', { ...base, trackedDays: 2, goalDays: 2 }), false);
  assert.equal(isTaskDone('goal_all', { ...base, trackedDays: 3, goalDays: 3 }), true);
  assert.equal(isTaskDone('goal_all', { ...base, trackedDays: 5, goalDays: 4 }), false);
});

test('tamamlanan görev sayısı katalogla sınırlıdır', () => {
  const excellent = { ...base, focusMinutes: 400, longestSessionMinutes: 90, goalDays: 7, trackedDays: 7 };
  assert.equal(completedTaskCount(excellent), TASK_CATALOG.length);
  assert.equal(taskProgress(excellent).filter((task) => task.done).length, TASK_CATALOG.length);
});

test('geçersiz/negatif metrikler sıfır sayılır', () => {
  const broken = { ...base, focusMinutes: Number.NaN, longestSessionMinutes: -10, goalDays: -1, trackedDays: -3 };
  assert.equal(completedTaskCount(broken), 0);
  for (const task of taskProgress(broken)) assert.equal(task.current, 0);
});
