import assert from 'node:assert/strict';
import test from 'node:test';

import {
  NOTIFICATION_TARGETS,
  resolveNotificationTarget,
  reviveSlots,
  weeklyTarget,
} from '../src/features/notifications/targets';
import { recallBucket, recallCopy } from '../workers/api/src/lib/push';

test('bildirim hedefi anahtar ve yol yazımlarını aynı ekrana çözer', () => {
  assert.equal(resolveNotificationTarget({ route: 'usage' }), '/usage');
  assert.equal(resolveNotificationTarget({ route: '/usage' }), '/usage');
  assert.equal(resolveNotificationTarget({ url: '/(tabs)/focus' }), '/focus');
  assert.equal(resolveNotificationTarget({ url: '/tabs/home' }), '/home');
  assert.equal(resolveNotificationTarget({ screen: 'reports' }), '/reports');
});

test('derin bağlantı adresi şema ve sorguyla birlikte çözülür', () => {
  assert.equal(
    resolveNotificationTarget({ url: 'dijitalgardiyan://reports?week=2026-W49' }),
    '/reports?week=2026-W49',
  );
  assert.equal(
    resolveNotificationTarget({ url: 'https://dijitalgardiyan.app/usage?from=2026-11-01&to=2026-11-30' }),
    '/usage?from=2026-11-01&to=2026-11-30',
  );
});

test('beyaz listede olmayan ekran ve parametreler yönlendirilmez', () => {
  assert.equal(resolveNotificationTarget({ route: 'admin-panel' }), null);
  assert.equal(resolveNotificationTarget({ route: '/payments' }), null);
  assert.equal(resolveNotificationTarget({}), null);
  assert.equal(resolveNotificationTarget(null), null);
  assert.equal(resolveNotificationTarget('usage'), null);
  // reports yalnızca week ve range kabul eder.
  assert.equal(
    resolveNotificationTarget({ url: '/reports?week=2026-W49&token=abc' }),
    '/reports?week=2026-W49',
  );
  // Değer içinde enjeksiyon denemesi reddedilir.
  assert.equal(resolveNotificationTarget({ url: '/usage?from=a%20b' }), '/usage');
});

test('haftanın her günü geçerli bir ekrana gider', () => {
  const routes = Array.from({ length: 7 }, (_, i) => weeklyTarget(i));
  assert.ok(routes.every((key) => key in NOTIFICATION_TARGETS));
  assert.equal(routes.length, 7);
  // Aynı gün her zaman aynı hedef: plan yeniden kurulunca sürpriz olmaz.
  assert.equal(weeklyTarget(3), weeklyTarget(10));
});

test('sık geri çağırma takvimi günleri ve çift hatırlatmaları kapsar', () => {
  const normal = reviveSlots(21, 0, false);
  assert.deepEqual(normal.map((s) => s.offsetDays), [2, 4, 7, 10]);
  assert.ok(normal.every((s) => !s.second));

  const frequent = reviveSlots(21, 0, true);
  const days = new Set(frequent.map((s) => s.offsetDays));
  assert.deepEqual([...days], [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 17, 21, 25, 30, 45, 60]);
  assert.ok(frequent.length > normal.length);
  // Çift hatırlatma dört saat sonra ve 24 saat sınırında sarar.
  const second = frequent.find((s) => s.second && s.offsetDays === 2);
  assert.equal(second?.hour, 1);
  // Benzersiz kimlik üretilebilsin diye gün + ikinci bayrağı tekil.
  const ids = frequent.map((s) => `${s.offsetDays}${s.second ? '-b' : ''}`);
  assert.equal(new Set(ids).size, ids.length);
});

test('push geri çağırma metni gün sayısına göre değişir', () => {
  assert.equal(recallBucket(2), 'short');
  assert.equal(recallBucket(4), 'medium');
  assert.equal(recallBucket(9), 'long');
  assert.notEqual(recallCopy('short', 0).body, recallCopy('short', 1).body);
  for (const bucket of ['short', 'medium', 'long'] as const) {
    const copy = recallCopy(bucket, 0);
    assert.ok(copy.title.trim() && copy.body.trim());
    assert.ok(copy.route in NOTIFICATION_TARGETS, `${bucket} hedefi geçerli olmalı`);
  }
});
