import assert from 'node:assert/strict';
import { test } from 'node:test';

import { mapLeaderboardRows } from '../src/features/social/leaderboardModel';

const base = {
  username: 'ayse',
  display_name: 'Ayşe',
  avatar_url: null,
  points: 10,
  goal_rate: 50,
  focus_minutes: 30,
  screen_minutes: 120,
  is_self: false,
};

test('sıralama sunucudan gelen sırayı korur', () => {
  const rows = mapLeaderboardRows([
    { ...base, rank: 2, user_id: 'b', username: 'burak', display_name: 'Burak', points: 62 },
    { ...base, rank: 1, user_id: 'a', username: 'ayse', display_name: 'Ayşe', points: 91 },
  ]);

  assert.deepEqual(
    rows.map((row) => row.userId),
    ['a', 'b'],
  );
});

test('sayısal alanlar dize olarak gelse de tam sayıya çevrilir', () => {
  const [row] = mapLeaderboardRows([
    { ...base, rank: '3', user_id: 'c', points: '48', goal_rate: '75', focus_minutes: '65', screen_minutes: '240' },
  ]);

  assert.equal(row?.rank, 3);
  assert.equal(row?.points, 48);
  assert.equal(row?.goalRate, 75);
  assert.equal(row?.focusMinutes, 65);
  assert.equal(row?.screenMinutes, 240);
});

test('hedef oranı 0-100 aralığına kırpılır, negatif değerler sıfırlanır', () => {
  const [row] = mapLeaderboardRows([
    { ...base, rank: 1, user_id: 'd', points: -5, goal_rate: 140, focus_minutes: -1 },
  ]);

  assert.equal(row?.points, 0);
  assert.equal(row?.goalRate, 100);
  assert.equal(row?.focusMinutes, 0);
});

test('görünen ad boşsa kullanıcı adına düşer', () => {
  const [row] = mapLeaderboardRows([{ ...base, rank: 1, user_id: 'e', display_name: '  ' }]);

  assert.equal(row?.displayName, 'ayse');
});
