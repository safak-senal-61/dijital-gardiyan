import assert from 'node:assert/strict';
import { test } from 'node:test';

import { hashPassword, timingSafeEqual, verifyPassword } from '../workers/api/src/lib/crypto';
import { signToken, verifyToken } from '../workers/api/src/lib/jwt';
import {
  dayDiff,
  isIsoDate,
  levelFromXp,
  weekStartOf,
  weeklyScore,
  XP_PER_LEVEL,
  MAX_LEVEL,
} from '../workers/api/src/lib/xp';
import { levelFromXp as clientLevelFromXp } from '../src/features/gamification/level';

const SECRET = 'test-secret-that-is-longer-than-thirty-two-chars';

test('parola PBKDF2 ile tuzlanır ve doğrulanır', async () => {
  const { hash, salt, iterations } = await hashPassword('gardiyan-123', 10_000);
  assert.equal(iterations, 10_000);
  assert.notEqual(hash, 'gardiyan-123');
  assert.equal(await verifyPassword('gardiyan-123', hash, salt, iterations), true);
  assert.equal(await verifyPassword('gardiyan-124', hash, salt, iterations), false);
});

test('aynı parola farklı tuzla farklı özet üretir', async () => {
  const first = await hashPassword('gardiyan-123', 10_000);
  const second = await hashPassword('gardiyan-123', 10_000);
  assert.notEqual(first.hash, second.hash);
  assert.notEqual(first.salt, second.salt);
});

test('çok düşük PBKDF2 turu reddedilir', async () => {
  await assert.rejects(() => hashPassword('x', 1000));
});

test('sabit zamanlı karşılaştırma uzunluk farkını yakalar', () => {
  assert.equal(timingSafeEqual('abc', 'abc'), true);
  assert.equal(timingSafeEqual('abc', 'abd'), false);
  assert.equal(timingSafeEqual('abc', 'abcd'), false);
});

test('JWT imzalanır, doğrulanır ve yanlış anahtarla reddedilir', async () => {
  const token = await signToken({ sub: 'u1', sid: 's1', ver: 1 }, SECRET, 60);
  const claims = await verifyToken(token, SECRET);
  assert.equal(claims?.sub, 'u1');
  assert.equal(claims?.sid, 's1');
  assert.equal(await verifyToken(token, `${SECRET}-baska`), null);
});

test('süresi dolmuş JWT reddedilir', async () => {
  const token = await signToken({ sub: 'u1', sid: 's1', ver: 1 }, SECRET, -1);
  assert.equal(await verifyToken(token, SECRET), null);
});

test('kısa AUTH_SECRET ile imzalama yapılmaz', async () => {
  await assert.rejects(() => signToken({ sub: 'u1', sid: 's1', ver: 1 }, 'kisa', 60));
});

test('bozuk JWT biçimi reddedilir', async () => {
  assert.equal(await verifyToken('a.b', SECRET), null);
  assert.equal(await verifyToken('a.b.c', SECRET), null);
});

test('sunucu ve istemci seviye sabitleri ayrışmamış', () => {
  assert.equal(XP_PER_LEVEL, 250);
  assert.equal(MAX_LEVEL, 50);
  for (const xp of [0, 249, 250, 1000, 12_500, 99_999]) {
    assert.deepEqual(levelFromXp(xp), clientLevelFromXp(xp));
  }
});

test('haftalık puan yalnızca ekran süresine dayanmaz', () => {
  const perfect = weeklyScore({ daysTracked: 7, daysGoalMet: 7, focusMinutes: 7 * 60, tasksDone: 14, improved: true });
  assert.equal(perfect.score, 100);

  const noGoals = weeklyScore({ daysTracked: 7, daysGoalMet: 0, focusMinutes: 0, tasksDone: 0, improved: false });
  assert.equal(noGoals.score, 0);

  const half = weeklyScore({ daysTracked: 7, daysGoalMet: 3, focusMinutes: 0, tasksDone: 0, improved: false });
  assert.ok(half.score > 0 && half.score < 20, `beklenmeyen puan: ${half.score}`);
});

test('puan girdileri üst sınıra kırpılır', () => {
  const over = weeklyScore({ daysTracked: 99, daysGoalMet: 99, focusMinutes: 99_999, tasksDone: 999, improved: true });
  assert.equal(over.score, 100);
});

test('ISO tarih doğrulaması takvimde olmayan günü reddeder', () => {
  assert.equal(isIsoDate('2026-12-01'), true);
  assert.equal(isIsoDate('2026-02-30'), false);
  assert.equal(isIsoDate('2026-2-1'), false);
  assert.equal(isIsoDate('dün'), false);
  assert.equal(isIsoDate(20261201), false);
});

test('hafta başı pazartesi olarak hesaplanır', () => {
  assert.equal(weekStartOf('2026-12-01'), '2026-11-30'); // salı → pazartesi
  assert.equal(weekStartOf('2026-11-30'), '2026-11-30'); // pazartesi
  assert.equal(weekStartOf('2026-12-06'), '2026-11-30'); // pazar
  assert.equal(dayDiff('2026-12-06', '2026-11-30'), 6);
});
