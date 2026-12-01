import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  AUTH_RULE,
  CATALOG_RULE,
  LOGIN_RULE,
  READ_RULE,
  WRITE_RULE,
  bucketFor,
  clientIp,
  decide,
  ruleFor,
  windowResetSeconds,
  windowStart,
} from '../workers/api/src/lib/rateLimit';

test('kova seçimi yola ve metoda göre ayrışır', () => {
  assert.equal(bucketFor('POST', '/v1/auth/login'), 'login');
  assert.equal(bucketFor('POST', '/v1/auth/signup'), 'auth');
  assert.equal(bucketFor('GET', '/v1/apps/lookup'), 'catalog');
  assert.equal(bucketFor('GET', '/v1/me'), 'read');
  assert.equal(bucketFor('POST', '/v1/usage/daily'), 'write');
  assert.equal(bucketFor('DELETE', '/v1/friends'), 'write');
});

test('her kovanın kendi kuralı var ve parola kotası en dar olan', () => {
  assert.equal(ruleFor('login'), LOGIN_RULE);
  assert.equal(ruleFor('auth'), AUTH_RULE);
  assert.equal(ruleFor('catalog'), CATALOG_RULE);
  assert.equal(ruleFor('read'), READ_RULE);
  assert.equal(ruleFor('write'), WRITE_RULE);
  assert.ok(LOGIN_RULE.limit < AUTH_RULE.limit);
  assert.ok(AUTH_RULE.limit < WRITE_RULE.limit);
  assert.ok(LOGIN_RULE.limit < CATALOG_RULE.limit);
});

test('pencere başlangıcı pencere boyunca sabit kalır', () => {
  const t0 = 1_700_000_040_000; // pencere sınırına hizalı
  assert.equal(windowStart(t0, 60), windowStart(t0 + 59_000, 60));
  assert.notEqual(windowStart(t0, 60), windowStart(t0 + 60_000, 60));
  assert.equal(windowStart(t0, 60) % 60, 0);
});

test('pencere sonuna kalan süre 1 ile pencere boyu arasında', () => {
  for (const offset of [0, 1_000, 30_000, 59_999]) {
    const left = windowResetSeconds(1_700_000_000_000 + offset, 60);
    assert.ok(left >= 1 && left <= 60, `offset ${offset} -> ${left}`);
  }
});

test('kota aşımı engellenir, sınırda izin verilir', () => {
  const now = 1_700_000_000_000;
  assert.equal(decide(LOGIN_RULE.limit, LOGIN_RULE, now).allowed, true);
  const over = decide(LOGIN_RULE.limit + 1, LOGIN_RULE, now);
  assert.equal(over.allowed, false);
  assert.equal(over.remaining, 0);
  assert.equal(decide(1, LOGIN_RULE, now).remaining, LOGIN_RULE.limit - 1);
});

test('bozuk sayaç değeri güvenli biçimde sıfıra indirilir', () => {
  const decision = decide(Number.NaN, AUTH_RULE, 1_700_000_000_000);
  assert.equal(decision.allowed, true);
  assert.equal(decision.remaining, AUTH_RULE.limit);
});

test('istemci IP başlıkları sırayla okunur', () => {
  const withCf = new Request('https://x.dev/v1/me', { headers: { 'cf-connecting-ip': '203.0.113.5' } });
  assert.equal(clientIp(withCf), '203.0.113.5');
  const forwarded = new Request('https://x.dev/v1/me', { headers: { 'x-forwarded-for': '198.51.100.7, 10.0.0.1' } });
  assert.equal(clientIp(forwarded), '198.51.100.7');
  assert.equal(clientIp(new Request('https://x.dev/v1/me')), 'unknown');
});
