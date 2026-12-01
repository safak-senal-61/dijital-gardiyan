import assert from 'node:assert/strict';
import { test } from 'node:test';

import { breakpointFor } from '../src/design-system/breakpoints';

test('telefon genişliklerinde içerik tam genişlik kullanır', () => {
  const bp = breakpointFor(390);
  assert.equal(bp.isTablet, false);
  assert.equal(bp.isWide, false);
  assert.equal(bp.contentMaxWidth, 390);
  assert.equal(bp.gridColumns, 4);
});

test('dar telefonlarda ızgara üç sütuna iner', () => {
  assert.equal(breakpointFor(320).gridColumns, 3);
});

test('tablette içerik ortalanır ve sütun artar', () => {
  const bp = breakpointFor(768);
  assert.equal(bp.isTablet, true);
  assert.equal(bp.contentMaxWidth, 760);
  assert.equal(bp.gridColumns, 5);
});

test('geniş pencerede içerik en fazla 980dp', () => {
  const bp = breakpointFor(1440);
  assert.equal(bp.isWide, true);
  assert.equal(bp.contentMaxWidth, 980);
  assert.equal(bp.gridColumns, 6);
});

test('geçersiz genişlikte varsayılan telefona düşer', () => {
  assert.equal(breakpointFor(Number.NaN).width, 390);
  assert.equal(breakpointFor(0).width, 390);
});
