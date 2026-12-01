// Web export'unu göreli yollara çevirir ve el yazısı fontlarını gömer.
//
// 1) Önizleme proxy'si siteyi bir alt dizin altında servis ettiği için
//    "/assets/..." ve "/_expo/..." mutlak yollar 404 verir → göreli yapılır.
// 2) Kısıtlı (CSP `sandbox`) ortamlarda font dosyaları ağdan yüklenemiyor;
//    bu yüzden woff2'lere alt küme alınmış el yazısı fontları CSS'e data URI
//    olarak gömülür. Native tarafta değişiklik yoktur (orada ttf kullanılır).
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const dir = process.argv[2] ?? 'dist-web';

const htmlPath = path.join(dir, 'index.html');
const html = await readFile(htmlPath, 'utf8');

const jsDir = path.join(dir, '_expo/static/js/web');
let patched = 0;
for (const file of await readdir(jsDir)) {
  if (!file.endsWith('.js')) continue;
  const full = path.join(jsDir, file);
  const src = await readFile(full, 'utf8');
  let next = src.replaceAll('"/assets/', '"assets/').replaceAll('"/_expo/static/js/web/', '"_expo/static/js/web/');
  // Rota parçaları tembel yüklenirken taban adres `location.pathname`'den canlı
  // okunuyordu; yönlendirme sonrası ("/welcome") bu mutlak kök yol üretip 404
  // veriyordu. İlk yüklemedeki taban adresi sabitleyip onu kullanıyoruz.
  const before = next;
  next = next.replaceAll('location.origin+location.pathname', '(globalThis.__DG_BASE__||location.origin+location.pathname)');
  if (next === src) continue;
  patched += src.split('"/assets/').length - 1 + src.split('"/_expo/static/js/web/').length - 1;
  if (next !== before) patched += 1;
  await writeFile(full, next);
}

async function fontCss() {
  const fontDir = path.join(process.cwd(), 'src/assets/fonts/web');
  const manifestPath = path.join(fontDir, 'fonts.json');
  if (!existsSync(manifestPath)) return '';
  const faces = JSON.parse(await readFile(manifestPath, 'utf8'));
  const rules = [];
  for (const face of faces) {
    const file = path.join(fontDir, face.file);
    if (!existsSync(file)) continue;
    const base64 = (await readFile(file)).toString('base64');
    const family = face.file.replace(/\.woff2$/, '') + '-hd';
    rules.push(
      `@font-face{font-family:'${family}';font-style:${face.style};font-weight:${face.weight};` +
        `font-display:swap;src:url(data:font/woff2;base64,${base64}) format('woff2');}`,
    );
  }
  return rules.join('\n');
}

const css = await fontCss();
// İlk yüklemedeki dizin: yol öneki altında servis edilirken rota parçalarının
// doğru yere gitmesi için. Kök alan adında sonuç "/" olur, davranış değişmez.
const baseScript = `<script>globalThis.__DG_BASE__=(location.origin+location.pathname).replace(/[^/]*$/,'');</script>`;

const finalHtml = html
  .replace('<head>', `<head>${baseScript}`)
  .replaceAll('src="/_expo/', 'src="./_expo/')
  .replaceAll('href="/favicon.ico"', 'href="./favicon.ico"')
  .replace('</head>', `<style id="hand-fonts">\n${css}\n</style></head>`);

await writeFile(htmlPath, finalHtml);
console.log(
  `postexport: gövde göreli, ${patched} varlık yolu düzeltildi, ${css ? 'el yazısı fontları gömüldü' : 'font gömülmedi'}`,
);
