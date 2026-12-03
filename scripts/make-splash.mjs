#!/usr/bin/env node
// Açılış görselini kullanıcının gönderdiği görselden üretir.
//
// Kaynak 426x923 gibi küçük ve telefon oranında; native splash "cover" ile
// basıldığında hiçbir cihazda boşluk kalmaması için görsel 1242x2688'e
// (9:19.5) oransal olarak büyütülür, keskinleştirilir ve kenarları zemin
// rengini bozmayacak şekilde taşırılır.

import { copyFileSync } from 'node:fs';
import sharp from 'sharp';

const SRC = 'assets/splash-source.jpg';
const OUT = 'assets/splash-full.jpg';
const W = 1242;
const H = 2688;

const meta = await sharp(SRC).metadata();
if (!meta.width || !meta.height) throw new Error('Kaynak görsel okunamadı.');

// Tam ekranı kaplayacak şekilde (oranı koruyarak) ölçekle ve keskinleştir.
await sharp(SRC)
  .resize({ width: W, height: H, fit: 'cover', position: 'center', kernel: 'lanczos3' })
  .sharpen({ sigma: 0.8 })
  .jpeg({ quality: 92, chromaSubsampling: '4:4:4' })
  .toFile(OUT);

// Uygulama içi animasyon da aynı görseli kullanır.
copyFileSync(OUT, 'assets/splash-animated.jpg');

await sharp(OUT).resize({ width: 480 }).png().toFile('/tmp/splash-preview2.png');
const out = await sharp(OUT).metadata();
console.log(`splash-full.jpg ${out.width}x${out.height} (kaynak ${meta.width}x${meta.height})`);
