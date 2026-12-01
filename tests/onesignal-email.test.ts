import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildEmailVerificationEmail,
  buildPasswordResetEmail,
  generateSixDigitCode,
  hashAuthCode,
} from '../workers/api/src/lib/onesignal';
import { bucketFor, EMAIL_RULE, ruleFor } from '../workers/api/src/lib/rateLimit';

test('6 haneli doğrulama kodu üretilir', () => {
  for (let i = 0; i < 20; i += 1) {
    const code = generateSixDigitCode();
    assert.match(code, /^\d{6}$/);
  }
});

test('kod özeti aynı girdiyle deterministik ve farklı kodla farklıdır', async () => {
  const a = await hashAuthCode('123456', 'id-1', 'secret-key');
  const b = await hashAuthCode('123456', 'id-1', 'secret-key');
  const c = await hashAuthCode('654321', 'id-1', 'secret-key');
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.equal(a.length, 64);
});

test('şifre sıfırlama ve doğrulama e-postaları HTML kaçışı uygular', () => {
  const reset = buildPasswordResetEmail('482910', '<script>alert(1)</script>');
  assert.match(reset.html, /482910/);
  assert.doesNotMatch(reset.html, /<script>/);

  const verify = buildEmailVerificationEmail('918273', 'omer&ali');
  assert.match(verify.html, /918273/);
  assert.match(verify.html, /omer&amp;ali/);
});

test('e-posta ve şifre sıfırlama uçları sıkı hız sınırına düşer', () => {
  assert.equal(bucketFor('POST', '/v1/auth/password/forgot'), 'email');
  assert.equal(bucketFor('POST', '/v1/auth/password/reset'), 'email');
  assert.equal(bucketFor('POST', '/v1/auth/email/send'), 'email');
  assert.equal(bucketFor('POST', '/v1/auth/email/verify'), 'email');
  assert.deepEqual(ruleFor('email'), EMAIL_RULE);
});
