#!/usr/bin/env node
// İsteğe bağlı release imzası.
//
// GitHub deposuna şu gizli değerler eklenirse APK kendi keystore'unla imzalanır:
//   ANDROID_KEYSTORE_BASE64   (base64 .jks dosyası)
//   ANDROID_KEYSTORE_PASSWORD
//   ANDROID_KEY_ALIAS
//   ANDROID_KEY_PASSWORD
//
// Gizli değer yoksa betik hiçbir şey yapmaz ve derleme Expo şablonunun
// varsayılanıyla (hata ayıklama anahtarı) devam eder; APK yine kurulabilir.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const GRADLE = 'android/app/build.gradle';
const KEYSTORE = 'android/app/release.keystore';

const encoded = process.env.ANDROID_KEYSTORE_BASE64?.trim();

if (!encoded) {
  console.log('Keystore gizli değeri yok; hata ayıklama anahtarıyla derlenecek.');
  process.exit(0);
}

const required = [
  'ANDROID_KEYSTORE_PASSWORD',
  'ANDROID_KEY_ALIAS',
  'ANDROID_KEY_PASSWORD',
];
const missing = required.filter((key) => !process.env[key]?.trim());
if (missing.length > 0) {
  console.error(`Eksik gizli değer: ${missing.join(', ')}`);
  process.exit(1);
}

if (!existsSync(GRADLE)) {
  console.error(`${GRADLE} yok; önce "npx expo prebuild" çalıştırılmalı.`);
  process.exit(1);
}

writeFileSync(KEYSTORE, Buffer.from(encoded, 'base64'));

let gradle = readFileSync(GRADLE, 'utf8');

const marker = '// release-imza (github actions)';
if (gradle.includes(marker)) {
  console.log('İmza yapılandırması zaten ekli.');
  process.exit(0);
}

const signingBlock = `    signingConfigs {
        debug {`;
if (!gradle.includes(signingBlock)) {
  console.error('signingConfigs bloğu bulunamadı; imza yapılandırması eklenemedi.');
  process.exit(1);
}

gradle = gradle.replace(
  signingBlock,
  `${marker}
    signingConfigs {
        release {
            storeFile file('release.keystore')
            storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD')
            keyAlias System.getenv('ANDROID_KEY_ALIAS')
            keyPassword System.getenv('ANDROID_KEY_PASSWORD')
        }
        debug {`,
);

const releaseType = `        release {
            // Caution! In production, you need to generate your own keystore file.
            // see https://reactnative.dev/docs/signed-apk-android.
            signingConfig signingConfigs.debug`;
if (!gradle.includes(releaseType)) {
  console.error('release buildType bloğu beklenen biçimde değil; imza değiştirilemedi.');
  process.exit(1);
}
gradle = gradle.replace(releaseType, releaseType.replace('signingConfigs.debug', 'signingConfigs.release'));

writeFileSync(GRADLE, gradle);
console.log('Release imzası keystore ile yapılandırıldı.');
