import assert from 'node:assert/strict';
import test from 'node:test';

import { formatDateInput, formatTimeInput, shiftTimeMinutes } from '../src/lib/inputMasks';

test('formatTimeInput 2 hane girilince otomatik : ekler ve sınırı aşmaz', () => {
  assert.equal(formatTimeInput('14'), '14:');
  assert.equal(formatTimeInput('14344'), '14:34');
  assert.equal(formatTimeInput('29'), '23:');
  assert.equal(formatTimeInput('1495'), '14:55');
  assert.equal(formatTimeInput('14', '14:'), '14');
});

test('formatDateInput otomatik - ekler ve ay/gün sınırlarını korur', () => {
  assert.equal(formatDateInput('2026'), '2026-');
  assert.equal(formatDateInput('202612'), '2026-12-');
  assert.equal(formatDateInput('202619'), '2026-12-');
  assert.equal(formatDateInput('20261239'), '2026-12-31');
  assert.equal(formatDateInput('20260000'), '2026-01-01');
  assert.equal(formatDateInput('2026-12', '2026-12-'), '2026-12');
});

test('shiftTimeMinutes saat/dakikayı 24 saat içinde kaydırır', () => {
  assert.equal(shiftTimeMinutes('22:00', 15), '22:15');
  assert.equal(shiftTimeMinutes('23:50', 15), '00:05');
  assert.equal(shiftTimeMinutes('00:05', -15), '23:50');
});
