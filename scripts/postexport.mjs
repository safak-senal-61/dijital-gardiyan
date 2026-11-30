// Web export'u göreli yollara çevirir: önizleme proxy'si siteyi bir alt dizin
// altında servis ettiği için "/assets/..." ve "/_expo/..." mutlak yollar 404 verir.
import { readFile, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const dir = process.argv[2] ?? 'dist-web';

const htmlPath = path.join(dir, 'index.html');
const html = await readFile(htmlPath, 'utf8');
await writeFile(
  htmlPath,
  html.replaceAll('src="/_expo/', 'src="./_expo/').replaceAll('href="/favicon.ico"', 'href="./favicon.ico"'),
);

const jsDir = path.join(dir, '_expo/static/js/web');
let patched = 0;
for (const file of await readdir(jsDir)) {
  if (!file.endsWith('.js')) continue;
  const full = path.join(jsDir, file);
  const src = await readFile(full, 'utf8');
  const next = src.replaceAll('"/assets/', '"assets/').replaceAll('"/_expo/static/js/web/', '"_expo/static/js/web/');
  if (next === src) continue;
  patched += src.split('"/assets/').length - 1 + src.split('"/_expo/static/js/web/').length - 1;
  await writeFile(full, next);
}

console.log(`postexport: index.html göreli, ${patched} varlık yolu düzeltildi`);
