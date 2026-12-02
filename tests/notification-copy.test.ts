import assert from 'node:assert/strict';
import test from 'node:test';

import { nudgeCopy, reviveCopy, weeklyCopy } from '../src/features/notifications/copy';

test('haftalık metinler yedi günü kapsar ve birbirinden farklıdır', () => {
  for (const language of ['tr', 'en'] as const) {
    for (const persona of ['guest', 'member'] as const) {
      const copy = weeklyCopy(persona, language);
      assert.equal(copy.length, 7);
      assert.equal(new Set(copy.map((c) => c.body)).size, 7);
      assert.ok(copy.every((c) => c.title.trim().length > 0 && c.body.trim().length > 0));
    }
  }
});

test('geri çağırma metinleri kişiye göre ayrışır', () => {
  const guest = reviveCopy('guest', 'tr').map((c) => c.title);
  const member = reviveCopy('member', 'tr').map((c) => c.title);
  assert.equal(new Set(guest).size, guest.length);
  assert.notDeepEqual(guest, member);
});

test('uygulama içi hatırlatma her gösterimde sıradaki metne geçer', () => {
  const seen = [0, 1, 2, 3].map((i) => nudgeCopy('member', 'tr', i).body);
  assert.equal(new Set(seen).size, 4);
  // Dördüncüden sonra başa döner.
  assert.equal(nudgeCopy('member', 'tr', 4).body, seen[0]);
  assert.equal(nudgeCopy('guest', 'en', 0).title.length > 0, true);
});
