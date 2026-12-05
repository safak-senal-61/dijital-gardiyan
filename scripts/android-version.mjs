#!/usr/bin/env node
// Android derlemesinde versionCode/versionName'i tek yerden ayarlar.
// prebuild bu değerleri app.json'dan üretir; burada sürüm adı app.json ile
// aynı kalır, versionCode ise GitHub çalıştırma numarasına göre artar ki her
// derleme cihaz üstüne kurulabilsin.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const GRADLE_CANDIDATES = ['android/app/build.gradle', 'android/app/build.gradle.kts'];
const GRADLE = GRADLE_CANDIDATES.find((path) => existsSync(path));
const APP_JSON = 'app.json';

if (!GRADLE) {
  console.error(
    `${GRADLE_CANDIDATES.join(' veya ')} yok; önce "npx expo prebuild" çalıştırılmalı.`,
  );
  process.exit(1);
}

const appJson = JSON.parse(readFileSync(APP_JSON, 'utf8'));
const version = String(appJson?.expo?.version ?? '0.1.0');

const runNumber = Number.parseInt(process.env.GITHUB_RUN_NUMBER ?? '', 10);
const configuredCode = Number(appJson?.expo?.android?.versionCode ?? 0);
// EAS'in uzak versionCode'su GitHub çalıştırma numarasından büyük olabilir.
// app.json'daki taban değerin altına düşmeyerek APK'nın cihaz üstüne
// kurulabilmesini koru.
const versionCode = Math.max(
  Number.isFinite(configuredCode) ? configuredCode : 0,
  Number.isFinite(runNumber) && runNumber > 0 ? runNumber : 1,
);

let gradle = readFileSync(GRADLE, 'utf8');

// Prebuild app.json değerlerini zaten yazmış olabilir. Bu yüzden "dosya
// değişmedi" başarısızlık değildir; asıl kontrol sürüm satırlarının varlığıdır.
const codePattern = /versionCode(?:\s*=\s*|\s+)\d+/;
const namePattern = /versionName(?:\s*=\s*|\s+)"[^"]*"/;
if (!codePattern.test(gradle) || !namePattern.test(gradle)) {
  console.error(`Sürüm satırları bulunamadı (${GRADLE}); biçim değişmiş olabilir.`);
  process.exit(1);
}

gradle = gradle.replace(codePattern, (matched) => {
  const separator = matched.includes('=') ? ' = ' : ' ';
  return `versionCode${separator}${versionCode}`;
});
gradle = gradle.replace(namePattern, (matched) => {
  const separator = matched.includes('=') ? ' = ' : ' ';
  return `versionName${separator}"${version}"`;
});

writeFileSync(GRADLE, gradle);
console.log(`${GRADLE}: versionCode ${versionCode} · versionName ${version}`);
