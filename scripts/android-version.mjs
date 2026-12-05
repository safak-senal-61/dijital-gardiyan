#!/usr/bin/env node
// Android derlemesinde versionCode/versionName'i tek yerden ayarlar.
// prebuild bu değerleri app.json'dan üretir; burada sürüm adı app.json ile
// aynı kalır, versionCode ise GitHub çalıştırma numarasına göre artar ki her
// derleme cihaz üstüne kurulabilsin.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const GRADLE = 'android/app/build.gradle';
const APP_JSON = 'app.json';

if (!existsSync(GRADLE)) {
  console.error(`${GRADLE} yok; önce "npx expo prebuild" çalıştırılmalı.`);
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
const before = gradle;

gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${version}"`);

if (gradle === before) {
  console.error('Sürüm satırları bulunamadı; build.gradle biçimi değişmiş olabilir.');
  process.exit(1);
}

writeFileSync(GRADLE, gradle);
console.log(`versionCode ${versionCode} · versionName ${version}`);
