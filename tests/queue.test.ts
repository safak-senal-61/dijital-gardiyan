import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  BASE_BACKOFF_MS,
  MAX_ATTEMPTS,
  MAX_BACKOFF_MS,
  MAX_ITEMS,
  afterAttempt,
  backoffMs,
  dueItems,
  emptyQueue,
  enqueue,
  itemKey,
  parseQueue,
  pendingCount,
} from '../src/features/cloud/queue';

const item = (date: string, kind: 'daily' | 'apps' = 'daily') => ({
  key: itemKey(kind, date),
  kind,
  payload: { date },
});

test('aynı gün için tek kayıt tutulur, yeni yükleme eskisini ezer', () => {
  const now = 1_700_000_000_000;
  let state = enqueue(emptyQueue(), [item('2026-12-01')], now);
  state = enqueue(state, [{ ...item('2026-12-01'), payload: { date: '2026-12-01', totalSeconds: 99 } }], now + 1000);
  assert.equal(state.items.length, 1);
  assert.deepEqual(state.items[0]?.payload, { date: '2026-12-01', totalSeconds: 99 });
  assert.equal(state.items[0]?.attempts, 0);
});

test('günlük ve uygulama kayıtları ayrı anahtar taşır', () => {
  const now = 1_700_000_000_000;
  const state = enqueue(emptyQueue(), [item('2026-12-01', 'daily'), item('2026-12-01', 'apps')], now);
  assert.equal(state.items.length, 2);
  assert.deepEqual(state.items.map((row) => row.key).sort(), ['apps:2026-12-01', 'daily:2026-12-01']);
});

test('kuyruk sınırsız büyümez, en eski kayıtlar düşer', () => {
  const now = 1_700_000_000_000;
  const many = Array.from({ length: MAX_ITEMS + 10 }, (_, index) => item(`2026-01-${String((index % 28) + 1).padStart(2, '0')}-${index}`));
  const state = enqueue(emptyQueue(), many, now);
  assert.equal(state.items.length, MAX_ITEMS);
});

test('bekleme süresi ikiye katlanır ve 30 dakikada durur', () => {
  assert.equal(backoffMs(0), BASE_BACKOFF_MS);
  assert.equal(backoffMs(1), BASE_BACKOFF_MS * 2);
  assert.equal(backoffMs(3), BASE_BACKOFF_MS * 8);
  assert.equal(backoffMs(20), MAX_BACKOFF_MS);
  assert.equal(backoffMs(-5), BASE_BACKOFF_MS);
});

test('yalnızca zamanı gelen kayıtlar denenir', () => {
  const now = 1_700_000_000_000;
  const state = enqueue(emptyQueue(), [item('2026-12-01'), item('2026-11-30')], now);
  assert.equal(dueItems(state, now).length, 2);
  const failed = afterAttempt(state, 'daily:2026-12-01', false, now).state;
  assert.equal(dueItems(failed, now).length, 1);
  assert.equal(dueItems(failed, now + BASE_BACKOFF_MS * 2).length, 2);
  assert.equal(pendingCount(failed, now), 1);
});

test('başarılı deneme kaydı düşürür', () => {
  const now = 1_700_000_000_000;
  const state = enqueue(emptyQueue(), [item('2026-12-01')], now);
  const result = afterAttempt(state, 'daily:2026-12-01', true, now);
  assert.equal(result.state.items.length, 0);
  assert.equal(result.dropped, false);
});

test('deneme sınırı aşılınca kayıt atılır ve bildirilir', () => {
  const now = 1_700_000_000_000;
  let state = enqueue(emptyQueue(), [item('2026-12-01')], now);
  let dropped = false;
  for (let i = 0; i < MAX_ATTEMPTS; i += 1) {
    const result = afterAttempt(state, 'daily:2026-12-01', false, now);
    state = result.state;
    dropped = result.dropped;
  }
  assert.equal(state.items.length, 0);
  assert.equal(dropped, true);
});

test('bozuk kayıt çökmez, boş kuyruğa döner', () => {
  assert.deepEqual(parseQueue(null), emptyQueue());
  assert.deepEqual(parseQueue('bozuk'), emptyQueue());
  assert.deepEqual(parseQueue('{"items":"x"}'), emptyQueue());
  assert.deepEqual(parseQueue('{"version":1,"items":[{"key":1}]}'), emptyQueue());
});

test('geçerli kayıtlar okunur, geçersizler ayıklanır', () => {
  const raw = JSON.stringify({
    version: 1,
    items: [
      { key: 'daily:2026-12-01', kind: 'daily', payload: {}, attempts: 1, nextAttemptAt: 5 },
      { key: 'daily:x', kind: 'bilinmeyen', payload: {}, attempts: 0, nextAttemptAt: 0 },
    ],
  });
  const state = parseQueue(raw);
  assert.equal(state.items.length, 1);
  assert.equal(state.items[0]?.key, 'daily:2026-12-01');
});
