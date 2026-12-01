import assert from 'node:assert/strict';
import { test } from 'node:test';

import { initialsOf, markFor } from '../src/features/apps/brandIcons';
import { fromApiLimit, toApiLimit } from '../src/features/limits/limitModel';
import type { AppLimit } from '../src/features/limits/useLimitsStore';

test('bilinen markalar paket adından da tanınır', () => {
  const whatsapp = markFor({ appIdentifier: 'com.whatsapp', displayName: 'WhatsApp' });
  assert.equal(whatsapp.glyph, 'whatsapp');
  const tiktok = markFor({ appIdentifier: 'com.zhiliaoapp.musically', displayName: 'TikTok' });
  assert.equal(tiktok.glyph, 'tiktok');
});

test('tanınmayan uygulama baş harf rozetine düşer ve rengi kararlıdır', () => {
  const first = markFor({ appIdentifier: 'com.example.notes', displayName: 'Notlar' });
  const second = markFor({ appIdentifier: 'com.example.notes', displayName: 'Notlar' });
  assert.equal(first.glyph, null);
  assert.equal(first.tone, second.tone);
  assert.equal(first.initials, 'NO');
});

test('baş harfler tek kelimede ilk iki harfi verir', () => {
  assert.equal(initialsOf('Trendyol'), 'TR');
  assert.equal(initialsOf('Google Drive'), 'GD');
  assert.equal(initialsOf('  '), '?');
});

test('limit sunucu eşlemesi gidiş-dönüşte korunur', () => {
  const limit: AppLimit = {
    appIdentifier: 'com.instagram.android',
    displayName: 'Instagram',
    dailyLimitSeconds: 1800,
    scheduleStart: '22:00',
    scheduleEnd: '07:00',
    weekdays: [1, 2, 3],
    lockDuringFocus: true,
    enabled: false,
  };
  const apiShape = toApiLimit(limit);
  assert.equal(apiShape.schedule?.start, '22:00');
  assert.deepEqual(apiShape.schedule?.days, [1, 2, 3]);
  const back = fromApiLimit({ ...apiShape, schedule: apiShape.schedule ?? {} });
  assert.equal(back.dailyLimitSeconds, 1800);
  assert.equal(back.enabled, false);
  assert.equal(back.scheduleEnd, '07:00');
});
