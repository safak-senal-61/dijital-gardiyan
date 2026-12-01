import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  isRawName,
  preferDisplayName,
  MIN_SCORE,
  buildSearchUrl,
  isAllowedArtwork,
  lookupCatalog,
  nameScore,
  parseResults,
  upscale,
} from '../src/features/apps/catalog';
import {
  MIN_MATCH_SCORE,
  pickBestMatch,
  scoreMatch,
  upscaleArtwork,
} from '../workers/api/src/lib/appCatalog';

const row = (over: Record<string, unknown> = {}) => ({
  trackName: 'WhatsApp Messenger',
  bundleId: 'net.whatsapp.WhatsApp',
  artworkUrl512: 'https://is1-ssl.mzstatic.com/image/thumb/abc/512x512bb.jpg',
  artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/abc/100x100bb.jpg',
  trackViewUrl: 'https://apps.apple.com/tr/app/id310633997',
  ...over,
});

test('arama adresi uygulama adını, ülkeyi ve yazılım türünü taşır', () => {
  const url = new URL(buildSearchUrl('  WhatsApp '));
  assert.equal(url.origin + url.pathname, 'https://itunes.apple.com/search');
  assert.equal(url.searchParams.get('term'), 'WhatsApp');
  assert.equal(url.searchParams.get('entity'), 'software');
  assert.equal(url.searchParams.get('country'), 'tr');
});

test('ad skoru birebir, önek ve kelime kapsamasına göre azalır', () => {
  assert.equal(nameScore('WhatsApp', 'whatsapp'), 100);
  assert.equal(nameScore('WhatsApp Messenger', 'whatsapp'), 85);
  assert.ok(nameScore('WhatsApp Messenger', 'messenger') === 72);
  assert.ok(nameScore('Instagram', 'whatsapp') === 0);
});

test('paket kimliği birebir eşleşince ad skorundan üstündür', () => {
  assert.equal(nameScore('Bilinmeyen Uygulama', 'whatsapp', 'com.whatsapp', 'com.whatsapp'), 120);
  assert.equal(nameScore('Bilinmeyen Uygulama', 'whatsapp', 'com.other', 'com.whatsapp'), 0);
});

test('yalnızca mzstatic alan adından logo kabul edilir', () => {
  assert.ok(isAllowedArtwork('https://is1-ssl.mzstatic.com/x/512x512bb.jpg'));
  assert.ok(!isAllowedArtwork('https://evil.example.com/x.jpg'));
  assert.ok(!isAllowedArtwork('http://is1-ssl.mzstatic.com/x.jpg'));
  assert.ok(!isAllowedArtwork(null));
  assert.ok(!isAllowedArtwork(42));
});

test('100x100 logo 512x512 adresine yükseltilir, diğer adresler değişmez', () => {
  assert.equal(
    upscale('https://is1-ssl.mzstatic.com/image/thumb/abc/100x100bb.jpg'),
    'https://is1-ssl.mzstatic.com/image/thumb/abc/512x512bb.jpg',
  );
  assert.equal(
    upscale('https://is1-ssl.mzstatic.com/image/thumb/abc/source.png'),
    'https://is1-ssl.mzstatic.com/image/thumb/abc/source.png',
  );
});

test('parseResults zayıf eşleşmeyi reddeder, uydurmaz', () => {
  const weak = parseResults({ results: [row({ trackName: 'Bankacılık' })] }, 'whatsapp');
  assert.equal(weak, null);
  assert.equal(MIN_SCORE, 55);
});

test('parseResults en iyi satırı seçer ve logosunu büyütür', () => {
  const hit = parseResults(
    { results: [row({ trackName: 'Mesaj Kutusu', bundleId: null }), row()] },
    'whatsapp',
  );
  assert.ok(hit);
  assert.equal(hit.name, 'WhatsApp Messenger');
  assert.equal(hit.artworkUrl, 'https://is1-ssl.mzstatic.com/image/thumb/abc/512x512bb.jpg');
  assert.equal(hit.storeUrl, 'https://apps.apple.com/tr/app/id310633997');
});

test('parseResults geçersiz gövdede null döner', () => {
  assert.equal(parseResults(null, 'whatsapp'), null);
  assert.equal(parseResults({ results: 'yok' }, 'whatsapp'), null);
  assert.equal(parseResults({ results: [] }, 'whatsapp'), null);
});

test('lookupCatalog ağ hatasında sessizce null döner', async () => {
  const failing = (async () => {
    throw new Error('offline');
  }) as unknown as typeof fetch;
  assert.equal(await lookupCatalog('whatsapp', { fetchImpl: failing }), null);

  const notOk = (async () => new Response('nope', { status: 429 })) as unknown as typeof fetch;
  assert.equal(await lookupCatalog('whatsapp', { fetchImpl: notOk }), null);
});

test('lookupCatalog çok kısa sorguyu hiç göndermez', async () => {
  let called = 0;
  const spy = (async () => {
    called += 1;
    return new Response('{}', { status: 200 });
  }) as unknown as typeof fetch;
  assert.equal(await lookupCatalog(' a ', { fetchImpl: spy }), null);
  assert.equal(called, 0);
});

test('lookupCatalog gerçek gövdeyi ayrıştırır', async () => {
  const ok = (async () => new Response(JSON.stringify({ results: [row()] }), { status: 200 })) as unknown as typeof fetch;
  const hit = await lookupCatalog('whatsapp', { fetchImpl: ok });
  assert.equal(hit?.name, 'WhatsApp Messenger');
});

test('worker tarafı aynı eşik ve puanlamayı uygular', () => {
  assert.equal(MIN_MATCH_SCORE, MIN_SCORE);
  assert.equal(scoreMatch({ name: 'WhatsApp' }, 'whatsapp'), 100);
  assert.equal(scoreMatch({ name: 'X', bundleId: 'com.whatsapp' }, 'whatsapp', 'com.whatsapp'), 120);
  assert.equal(upscaleArtwork('https://is1-ssl.mzstatic.com/a/100x100bb.jpg'), 'https://is1-ssl.mzstatic.com/a/512x512bb.jpg');
  assert.equal(upscaleArtwork('https://evil.example.com/a.jpg'), null);
});

test('pickBestMatch eşik altında null, üstünde indeks döner', () => {
  const entries = [{ name: 'Mesaj Kutusu' }, { name: 'WhatsApp Messenger' }];
  assert.deepEqual(pickBestMatch(entries, 'whatsapp'), { index: 1, score: 85 });
  assert.equal(pickBestMatch([{ name: 'Bankacılık' }], 'whatsapp'), null);
  assert.equal(pickBestMatch([], 'whatsapp'), null);
});

test('cihaz adı anlamlıysa korunur, paket kimliği ise katalog adı kullanılır', () => {
  assert.equal(isRawName('com.whatsapp', 'com.whatsapp'), true);
  assert.equal(isRawName('com.whatsapp', '  '), true);
  assert.equal(isRawName('com.whatsapp', 'WhatsApp'), false);
  assert.equal(isRawName('com.instagram.android', 'Instagram'), false);

  assert.equal(preferDisplayName('com.whatsapp', 'WhatsApp', 'WhatsApp Messenger'), 'WhatsApp');
  assert.equal(preferDisplayName('com.whatsapp', 'com.whatsapp', 'WhatsApp Messenger'), 'WhatsApp Messenger');
  assert.equal(preferDisplayName('com.whatsapp', '', ''), 'com.whatsapp');
});
