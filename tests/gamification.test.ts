import assert from 'node:assert/strict';
import { test } from 'node:test';

import { levelFromXp, MAX_LEVEL, XP_PER_LEVEL } from '../src/features/gamification/level';
import { toDailyUsageRows } from '../src/features/cloud/usageRows';
import { mapProfileHits } from '../src/features/social/profileRows';

test('XP seviyeye çevrilir ve kalan XP doğru hesaplanır', () => {
  const info = levelFromXp(XP_PER_LEVEL + 100);
  assert.equal(info.level, 2);
  assert.equal(info.remaining, XP_PER_LEVEL - 100);
  assert.equal(info.isMax, false);
});

test('negatif veya bozuk XP sıfır kabul edilir', () => {
  assert.equal(levelFromXp(-50).level, 1);
  assert.equal(levelFromXp(Number.NaN).level, 1);
});

test('üst seviyede ilerleme 1 ve kalan 0 olur', () => {
  const info = levelFromXp(MAX_LEVEL * XP_PER_LEVEL * 2);
  assert.equal(info.level, MAX_LEVEL);
  assert.equal(info.isMax, true);
  assert.equal(info.remaining, 0);
});

test('kullanım satırları yalnızca geçerli tarihleri taşır', () => {
  const rows = toDailyUsageRows(
    [
      { date: '2026-11-30', totalSeconds: 3600.4, apps: [], hourlySeconds: [] },
      { date: 'bozuk', totalSeconds: 100, apps: [], hourlySeconds: [] },
      { date: '2026-11-29', totalSeconds: 0, apps: [], hourlySeconds: [] },
    ],
    14400,
  );

  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], { usage_date: '2026-11-30', total_seconds: 3600, goal_seconds: 14400, source: 'device' });
});

test('profil araması görünen ad boşsa kullanıcı adına düşer', () => {
  const [hit] = mapProfileHits([
    { user_id: 'u1', username: 'ayse', display_name: '  ', avatar_url: null },
  ]);
  assert.equal(hit?.displayName, 'ayse');
});
