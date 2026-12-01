import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

import { coverage, flattenKeys, missingKeys, type LocaleTree } from '../src/i18n/keys';

const dir = new URL('../src/i18n/locales/', import.meta.url);
const load = (name: string): LocaleTree => JSON.parse(readFileSync(new URL(`${name}.json`, dir), 'utf8')) as LocaleTree;

const tr = load('tr');
const en = load('en');

test('Türkçe ve İngilizce aynı anahtar kümesini taşır', () => {
  assert.deepEqual(missingKeys(tr, en), []);
  assert.deepEqual(missingKeys(en, tr), []);
  assert.deepEqual(flattenKeys(tr), flattenKeys(en));
});

test('hiçbir çeviri değeri boş değil', () => {
  for (const name of readdirSync(dir).filter((file) => file.endsWith('.json'))) {
    const tree = load(name.replace(/\.json$/, ''));
    for (const key of flattenKeys(tree)) {
      const value = key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], tree);
      assert.equal(typeof value, 'string', `${name}: ${key} metin değil`);
      assert.ok((value as string).trim().length > 0, `${name}: ${key} boş`);
    }
  }
});

test('yeni bir dil eklenirken eksik anahtarlar raporlanır', () => {
  // Üçüncü dil bu ortamda eklenmedi; altyapı eksik anahtarı yakalıyor mu?
  const partial: LocaleTree = { common: { close: 'Schließen' }, home: {} };
  const missing = missingKeys(tr, partial);
  assert.ok(missing.includes('common.save'));
  assert.ok(missing.includes('reports.pdfTitle'));
  assert.ok(!missing.includes('common.close'));
  assert.ok(missing.length > 300);
  assert.ok(coverage(tr, partial) < 0.02);
});

test('tam dil kapsamı %100 döner', () => {
  assert.equal(coverage(tr, tr), 1);
  assert.equal(coverage(tr, en), 1);
});
