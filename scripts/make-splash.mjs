#!/usr/bin/env node
// Açılış görselini üretir. Elle çizilmiş hissi veren kalkan işareti, krem
// kâğıt zemini ve yumuşak ışıma; kenarlar zemin rengiyle aynı olduğu için
// "cover" kırpmasında hiçbir cihazda kenar/boşluk görünmez.
//
// Çıktılar:
//   assets/splash-full.png   tam ekran (native splash, cover)
//   assets/splash-mark.png   saydam zeminli işaret (uygulama içi animasyon)

import { writeFileSync } from 'node:fs';
import sharp from 'sharp';

const CREAM = '#FBF6F0';
const INK = '#2E2B27';
const ACCENT = '#C2603F';
const MINT = '#BFDCC8';
const BUTTER = '#F3DFA8';
const BLUSH = '#F0CDC4';
const SKY = '#CFE1EC';

const W = 1242;
const H = 2688;
const CX = W / 2;
const CY = H / 2;

// --- kalkan işareti (1024'lük kutuda, merkez 512) -------------------------
function shieldMark({ scale = 1, stroke = 26 } = {}) {
  // Hafif eğri, elle çizilmiş kalkan gövdesi.
  const body = 'M512 196 C604 238 690 258 748 268 C752 420 736 590 640 700 C586 762 544 786 512 800 C480 786 438 762 384 700 C288 590 272 420 276 268 C334 258 420 238 512 196 Z';
  const inner = 'M512 262 C582 294 646 310 690 318 C692 440 680 574 606 660 C566 706 536 726 512 738 C488 726 458 706 418 660 C344 574 332 440 334 318 C378 310 442 294 512 262 Z';
  const check = 'M408 508 C448 546 470 566 486 584 C512 522 566 448 636 392';
  return `
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="${body}" stroke="${INK}" stroke-width="${stroke}" opacity="0.94"/>
    <path d="${body}" stroke="${INK}" stroke-width="${stroke * 0.5}" opacity="0.22" transform="translate(5 7)"/>
    <path d="${inner}" stroke="${ACCENT}" stroke-width="${stroke * 0.62}" opacity="0.75"/>
    <path d="${check}" stroke="${ACCENT}" stroke-width="${stroke * 0.92}"/>
    <circle cx="512" cy="268" r="${stroke * 0.55}" fill="${ACCENT}" stroke="none" opacity="0.85"/>
  </g>`;
}

function texture(seedCount = 260) {
  let out = '';
  let seed = 7;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < seedCount; i += 1) {
    const x = rnd() * W;
    const y = rnd() * H;
    const len = 6 + rnd() * 26;
    const a = rnd() * Math.PI;
    out += `<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${(x + Math.cos(a) * len).toFixed(1)}" y2="${(y + Math.sin(a) * len).toFixed(1)}" stroke="${INK}" stroke-width="1.4" opacity="${(0.015 + rnd() * 0.02).toFixed(3)}"/>`;
  }
  return out;
}

function sparkles() {
  const spots = [
    [CX - 250, CY - 330, 1],
    [CX + 268, CY - 232, 0.85],
    [CX + 210, CY + 300, 0.7],
    [CX - 232, CY + 268, 0.6],
  ];
  return spots
    .map(
      ([x, y, s]) => `
    <g transform="translate(${x} ${y}) scale(${s})" stroke="${ACCENT}" stroke-width="9" stroke-linecap="round" opacity="0.55">
      <line x1="0" y1="-26" x2="0" y2="26"/>
      <line x1="-26" y1="0" x2="26" y2="0"/>
      <line x1="-18" y1="-18" x2="18" y2="18" opacity="0.5"/>
      <line x1="18" y1="-18" x2="-18" y2="18" opacity="0.5"/>
    </g>`,
    )
    .join('');
}

const background = `
  <defs>
    <radialGradient id="glow" cx="50%" cy="46%" r="52%">
      <stop offset="0%" stop-color="${SKY}" stop-opacity="0.55"/>
      <stop offset="55%" stop-color="${CREAM}" stop-opacity="0.1"/>
      <stop offset="100%" stop-color="${CREAM}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="warm" cx="50%" cy="78%" r="58%">
      <stop offset="0%" stop-color="${BUTTER}" stop-opacity="0.5"/>
      <stop offset="100%" stop-color="${CREAM}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="${CREAM}"/>
  <rect width="${W}" height="${H}" fill="url(#glow)"/>
  <rect width="${W}" height="${H}" fill="url(#warm)"/>
`;

const rings = `
  <g fill="none" stroke="${MINT}" stroke-width="10" opacity="0.5">
    <circle cx="${CX}" cy="${CY}" r="430"/>
  </g>
  <g fill="none" stroke="${BLUSH}" stroke-width="8" opacity="0.45" stroke-dasharray="26 34">
    <circle cx="${CX}" cy="${CY}" r="512"/>
  </g>
  <g fill="none" stroke="${MINT}" stroke-width="6" opacity="0.3">
    <circle cx="${CX}" cy="${CY}" r="596"/>
  </g>
`;

const dots = `
  <g fill="${ACCENT}" opacity="0.35">
    <circle cx="${CX - 430}" cy="${CY + 96}" r="9"/>
    <circle cx="${CX + 452}" cy="${CY - 60}" r="7"/>
  </g>
`;

const MARK_SCALE = 0.82;

const fullSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  ${background}
  ${texture()}
  <g transform="translate(${CX} ${CY})">
    ${rings}
    ${dots}
    <g transform="scale(${MARK_SCALE}) translate(${-512} ${-512})">
      ${shieldMark({ scale: 1 })}
    </g>
    ${sparkles()}
  </g>
</svg>`;

const markSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <g transform="translate(512 512) scale(0.9) translate(-512 -512)">
    ${shieldMark({ scale: 1 })}
  </g>
</svg>`;

await sharp(Buffer.from(fullSvg)).png({ compressionLevel: 9 }).toFile('assets/splash-full.png');
await sharp(Buffer.from(markSvg)).png({ compressionLevel: 9 }).toFile('assets/splash-mark.png');

// Küçük önizleme (gözle kontrol için).
await sharp(Buffer.from(fullSvg)).resize(360).png().toFile('/tmp/splash-preview.png');

const meta = await sharp('assets/splash-full.png').metadata();
writeFileSync('/tmp/splash-meta.json', JSON.stringify({ width: meta.width, height: meta.height }));
console.log(`splash-full.png ${meta.width}x${meta.height}`);
