/**
 * Elle çizilmiş görsel üretici.
 *
 * Her sahne, deterministik bir PRNG ile hafifçe sapan yollardan kurulur; aynı
 * tohum her zaman aynı çizimi verir. Çıktı: gerçek .svg dosyaları + bunları
 * React Native'e taşıyan `art.ts` kaydı. Böylece depoda büyük PNG yok, çizimler
 * her ekranda net ve tema rengine uyuyor.
 *
 * Kullanım: node scripts/make-art.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const OUT_DIR = 'src/assets/illustrations';
const DOODLE_DIR = 'src/assets/doodles';
const TEXTURE_DIR = 'src/assets/textures';

const C = {
  ink: '#2A2622',
  inkSoft: '#6B6157',
  paper: '#FFFCF5',
  lavender: '#E6DBFA',
  mint: '#D6EFDC',
  butter: '#FBEFB6',
  blush: '#F9D8D2',
  sky: '#D7E8FB',
  peach: '#FAE0C8',
  accent: '#4F46C8',
  tape: '#F3E7C9',
};

// — yardımcılar -------------------------------------------------------------

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const n = (v) => Math.round(v * 100) / 100;

/** Kapalı, hafif sapan yol (nokta dizisinden yumuşak eğri). */
function blob(points) {
  const p = points;
  let d = `M ${n(p[0][0])} ${n(p[0][1])}`;
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    d += ` Q ${n(a[0])} ${n(a[1])} ${n(mx)} ${n(my)}`;
  }
  return `${d} Z`;
}

function circlePoints(cx, cy, r, seed, segments = 16, jitter = 1.4) {
  const rand = mulberry32(seed);
  const pts = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2 - Math.PI / 2;
    const rr = r + (rand() * 2 - 1) * jitter;
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  return pts;
}

function roundRectPoints(x, y, w, h, r, seed, jitter = 1.2) {
  const rand = mulberry32(seed);
  const j = () => (rand() * 2 - 1) * jitter;
  const pts = [];
  const arc = (cx, cy, from, to) => {
    for (let i = 0; i <= 3; i++) {
      const a = from + ((to - from) * i) / 3;
      pts.push([cx + Math.cos(a) * r + j(), cy + Math.sin(a) * r + j()]);
    }
  };
  arc(x + w - r, y + r, -Math.PI / 2, 0);
  arc(x + w - r, y + h - r, 0, Math.PI / 2);
  arc(x + r, y + h - r, Math.PI / 2, Math.PI);
  arc(x + r, y + r, Math.PI, Math.PI * 1.5);
  return pts;
}

function line(x1, y1, x2, y2, seed, amp = 1.2, steps = 4) {
  const rand = mulberry32(seed);
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const off = (rand() * 2 - 1) * amp;
    pts.push([x1 + dx * t - (dy / len) * off, y1 + dy * t + (dx / len) * off]);
  }
  return `M ${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L ')}`;
}

function hatch(x, y, w, h, seed, step = 7) {
  const rand = mulberry32(seed);
  let d = '';
  for (let i = -h; i < w; i += step) {
    const off = (rand() * 2 - 1) * 1.2;
    d += `${line(x + i, y + h, x + i + h, y, seed + i, 0.8, 3)} `;
  }
  return d.trim();
}

const stroke = (d, { color = C.ink, width = 2.6, opacity = 1, fill = 'none' } = {}) =>
  `<path d="${d}" fill="${fill}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}"/>`;

/** Çift çizgi: kalemin kâğıda iki kez değmesi. */
const pencil = (d, opts = {}) =>
  stroke(d, opts) + stroke(d, { ...opts, width: (opts.width ?? 2.6) * 0.7, opacity: 0.28 });

function shape(points, fill, seed, { color = C.ink, width = 2.6 } = {}) {
  const d = blob(points);
  return (
    stroke(d, { fill, color, width }) +
    `<path d="${hatch(...boundingBox(points), seed)}" stroke="${color}" stroke-width="1.1" opacity="0.13" fill="none" stroke-linecap="round"/>`
  );
}

function boundingBox(points) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
}

function scene(body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200" fill="none">${body}</svg>\n`;
}

// — sahneler ---------------------------------------------------------------

const art = {};

// 1. Telefon + kalkan
art['onboarding-shield'] = (() => {
  const phone = roundRectPoints(40, 22, 82, 150, 18, 11);
  const shield = [
    [140, 96],
    [176, 108],
    [172, 146],
    [140, 170],
    [108, 146],
    [104, 108],
  ];
  return scene(
    shape(phone, C.paper, 21) +
      pencil(line(58, 52, 104, 52, 5, 0.8, 3), { width: 2.2 }) +
      pencil(line(58, 68, 92, 68, 7, 0.8, 3), { width: 2.2, opacity: 0.6 }) +
      pencil(line(58, 84, 98, 84, 9, 0.8, 3), { width: 2.2, opacity: 0.45 }) +
      stroke(blob(circlePoints(81, 148, 9, 31)), { width: 2 }) +
      shape(shield, C.mint, 33) +
      pencil(
        `M ${n(124)} ${n(128)} L ${n(138)} ${n(143)} L ${n(160)} ${n(114)}`,
        { width: 4.2 },
      ) +
      stroke(blob(circlePoints(158, 40, 12, 41, 12, 1.8)), { fill: C.butter, width: 2.2 }) +
      stroke(line(158, 30, 158, 50, 43, 0.6, 3) + ' ' + line(148, 40, 168, 40, 45, 0.6, 3), {
        width: 2,
        opacity: 0.5,
      }),
  );
})();

// 2. Saat + yaprak
art['onboarding-time'] = (() => {
  const face = circlePoints(100, 92, 54, 51, 18, 1.6);
  const leaf = [
    [58, 150],
    [76, 132],
    [92, 150],
    [74, 164],
  ];
  return scene(
    shape(face, C.sky, 53) +
      pencil(line(100, 92, 100, 62, 55, 0.8, 4), { width: 3 }) +
      pencil(line(100, 92, 124, 104, 57, 0.8, 4), { width: 3 }) +
      stroke(blob(circlePoints(100, 92, 4, 59, 8, 0.6)), { fill: C.ink, width: 1.6 }) +
      [0, 90, 180, 270].map((deg, i) => {
        const a = (deg / 180) * Math.PI;
        return stroke(line(100 + Math.cos(a) * 44, 92 + Math.sin(a) * 44, 100 + Math.cos(a) * 50, 92 + Math.sin(a) * 50, 61 + i, 0.5, 2), { width: 2 });
      }).join('') +
      shape(leaf, C.mint, 63) +
      pencil(line(74, 164, 74, 178, 65, 0.8, 3), { width: 2.4 }) +
      stroke(blob(circlePoints(140, 44, 10, 67, 10, 1)), { fill: C.butter, width: 2 }) +
      stroke(line(140, 34, 140, 54, 69, 0.6, 2), { width: 1.6, opacity: 0.6 }),
  );
})();

// 3. Filiz + saksı
art['onboarding-goal'] = (() => {
  const pot = [
    [64, 138],
    [136, 138],
    [124, 182],
    [76, 182],
  ];
  const leafL = [
    [98, 104],
    [70, 84],
    [66, 108],
    [94, 118],
  ];
  const leafR = [
    [102, 96],
    [132, 70],
    [138, 96],
    [106, 110],
  ];
  return scene(
    shape(pot, C.peach, 71) +
      pencil(line(60, 138, 140, 138, 73, 1, 4), { width: 3 }) +
      pencil(line(100, 138, 100, 96, 75, 1, 4), { width: 3.4 }) +
      shape(leafL, C.mint, 77) +
      shape(leafR, C.mint, 79) +
      stroke(blob(circlePoints(156, 40, 13, 81, 12, 1.6)), { fill: C.butter, width: 2.2 }) +
      [0, 45, 90, 135, 180, 225, 270, 315].map((deg, i) => {
        const a = (deg / 180) * Math.PI;
        return stroke(line(156 + Math.cos(a) * 18, 40 + Math.sin(a) * 18, 156 + Math.cos(a) * 24, 40 + Math.sin(a) * 24, 83 + i, 0.5, 2), { width: 1.8 });
      }).join(''),
  );
})();

// 4. Kupa
art['onboarding-trophy'] = (() => {
  const cup = [
    [76, 60],
    [124, 60],
    [120, 104],
    [80, 104],
  ];
  return scene(
    shape(cup, C.butter, 91) +
      stroke(
        `M ${n(76)} ${n(66)} C ${n(52)} ${n(64)} ${n(50)} ${n(92)} ${n(76)} ${n(92)}`,
        { width: 2.4 },
      ) +
      stroke(
        `M ${n(124)} ${n(66)} C ${n(148)} ${n(64)} ${n(150)} ${n(92)} ${n(124)} ${n(92)}`,
        { width: 2.4 },
      ) +
      pencil(line(100, 104, 100, 132, 93, 1, 4), { width: 3 }) +
      shape(roundRectPoints(76, 132, 48, 14, 5, 95), C.lavender, 97) +
      shape(roundRectPoints(66, 146, 68, 14, 5, 99), C.lavender, 101) +
      pencil(
        `M ${n(100)} ${n(76)} l ${n(4)} ${n(9)} l ${n(10)} ${n(1)} l ${n(-7)} ${n(7)} l ${n(2)} ${n(10)} l ${n(-9)} ${n(-5)} l ${n(-9)} ${n(5)} l ${n(2)} ${n(-10)} l ${n(-7)} ${n(-7)} l ${n(10)} ${n(-1)} Z`,
        { width: 2.2, opacity: 0.8 },
      ) +
      [
        [44, 44],
        [156, 52],
        [40, 100],
        [162, 104],
        [60, 26],
      ]
        .map(([x, y], i) =>
          stroke(line(x - 4, y - 4, x + 4, y + 4, 111 + i, 0.5, 2) + ' ' + line(x + 4, y - 4, x - 4, y + 4, 121 + i, 0.5, 2), {
            width: 2,
            color: i % 2 ? C.accent : C.ink,
            opacity: 0.7,
          }),
        )
        .join(''),
  );
})();

// 5. Kilit + anahtar
art['onboarding-lock'] = (() => {
  const body = roundRectPoints(58, 92, 84, 74, 14, 131);
  return scene(
    stroke(`M ${n(76)} ${n(94)} C ${n(76)} ${n(52)} ${n(124)} ${n(52)} ${n(124)} ${n(94)}`, {
      width: 5,
    }) +
      shape(body, C.lavender, 133) +
      stroke(blob(circlePoints(100, 122, 10, 135, 12, 1)), { fill: C.ink, width: 1.5 }) +
      pencil(line(100, 130, 100, 148, 137, 0.8, 3), { width: 4 }) +
      // anahtar
      stroke(blob(circlePoints(154, 60, 13, 139, 12, 1.2)), { width: 3 }) +
      pencil(line(154, 73, 154, 104, 141, 0.8, 4), { width: 3.4 }) +
      pencil(line(154, 96, 168, 96, 143, 0.6, 3), { width: 3 }) +
      pencil(line(154, 104, 166, 104, 145, 0.6, 3), { width: 3 }),
  );
})();

// 6. Boş grafik
art['state-chart'] = (() => {
  const sheet = roundRectPoints(34, 32, 132, 130, 10, 151, 1.4);
  return scene(
    shape(sheet, C.paper, 153) +
      pencil(line(56, 52, 140, 52, 155, 0.8, 4), { width: 2, opacity: 0.5 }) +
      stroke(line(56, 140, 56, 74, 157, 1, 5) + ' ' + line(56, 140, 146, 140, 159, 1, 5), { width: 2.4 }) +
      `<path d="M 64 126 L 84 108 L 102 118 L 122 88 L 140 96" stroke="${C.accent}" stroke-width="2.6" stroke-dasharray="7 7" stroke-linecap="round" fill="none"/>` +
      [84, 102, 122].map((x, i) => stroke(blob(circlePoints(x, i === 1 ? 118 : 108, 4, 161 + i, 8, 0.6)), { fill: C.butter, width: 1.8 })).join('') +
      pencil(
        `M ${n(140)} ${n(150)} l ${n(26)} ${n(-14)} l ${n(6)} ${n(10)} l ${n(-26)} ${n(14)} Z`,
        { width: 2.2 },
      ) +
      stroke(`M ${n(166)} ${n(136)} l ${n(4)} ${n(7)}`, { width: 2.2, color: C.accent }),
  );
})();

// 7. Odak: fincan + bitki
art['state-focus'] = (() => {
  const cup = [
    [62, 110],
    [138, 110],
    [128, 164],
    [72, 164],
  ];
  const leaf = [
    [156, 118],
    [178, 104],
    [180, 128],
    [158, 136],
  ];
  return scene(
    shape(cup, C.sky, 171) +
      pencil(line(58, 110, 142, 110, 173, 0.8, 4), { width: 3 }) +
      stroke(`M ${n(138)} ${n(120)} C ${n(164)} ${n(118)} ${n(164)} ${n(150)} ${n(132)} ${n(150)}`, { width: 3 }) +
      [`M 84 92 c 8 -10 -6 -16 2 -26`, `M 104 92 c 8 -10 -6 -16 2 -26`, `M 124 92 c 8 -10 -6 -16 2 -26`]
        .map((d, i) => stroke(d, { width: 2, opacity: 0.45, color: i === 1 ? C.accent : C.ink }))
        .join('') +
      shape(leaf, C.mint, 175) +
      stroke(blob(roundRectPoints(142, 150, 40, 32, 4, 177)), { fill: C.paper, width: 2.4 }) +
      pencil(line(150, 162, 172, 162, 179, 0.6, 3), { width: 1.8, opacity: 0.6 }) +
      pencil(line(150, 172, 166, 172, 181, 0.6, 3), { width: 1.8, opacity: 0.4 }),
  );
})();

// 8. Podyum + bayrak
art['state-trophy'] = (() => {
  return scene(
    shape(roundRectPoints(50, 120, 44, 52, 6, 191), C.butter, 193) +
      shape(roundRectPoints(96, 100, 44, 72, 6, 195), C.lavender, 197) +
      shape(roundRectPoints(142, 132, 40, 40, 6, 199), C.mint, 201) +
      pencil(line(118, 100, 118, 46, 203, 1, 4), { width: 3 }) +
      stroke(
        blob([
          [118, 46],
          [162, 56],
          [118, 72],
        ]),
        { fill: C.blush, width: 2.6 },
      ) +
      pencil(line(60, 84, 78, 84, 205, 0.6, 3) + ' ' + line(60, 94, 88, 94, 207, 0.6, 3), {
        width: 2,
        opacity: 0.45,
      }) +
      [72, 100, 118, 140, 160].map((x, i) =>
        stroke(line(x, 176, x + 2, 186, 209 + i, 0.6, 3), { width: 1.6, opacity: 0.35 }),
      ).join(''),
  );
})();

// 9. Profil maskotu: kalkan karakter
art['mascot-guardian'] = (() => {
  const shield = [
    [100, 34],
    [158, 54],
    [152, 116],
    [100, 166],
    [48, 116],
    [42, 54],
  ];
  return scene(
    shape(shield, C.butter, 211) +
      stroke(blob(circlePoints(80, 92, 7, 213, 10, 0.8)), { fill: C.ink, width: 1.4 }) +
      stroke(blob(circlePoints(120, 92, 7, 215, 10, 0.8)), { fill: C.ink, width: 1.4 }) +
      stroke(`M ${n(82)} ${n(116)} Q ${n(100)} ${n(134)} ${n(118)} ${n(116)}`, { width: 3 }) +
      stroke(blob(circlePoints(66, 112, 7, 217, 8, 1)), { fill: C.blush, width: 1.6, opacity: 0.9 }) +
      stroke(blob(circlePoints(134, 112, 7, 219, 8, 1)), { fill: C.blush, width: 1.6, opacity: 0.9 }) +
      pencil(
        `M ${n(100)} ${n(28)} l ${n(3)} ${n(7)} l ${n(8)} ${n(1)} l ${n(-6)} ${n(6)} l ${n(2)} ${n(8)} l ${n(-7)} ${n(-4)} l ${n(-7)} ${n(4)} l ${n(2)} ${n(-8)} l ${n(-6)} ${n(-6)} l ${n(8)} ${n(-1)} Z`,
        { width: 2.2 },
      ),
  );
})();

// 10. Giriş: kapı + kalp
art['auth-door'] = (() => {
  return scene(
    shape(
      [
        [58, 170],
        [58, 76],
        [100, 40],
        [142, 76],
        [142, 170],
      ],
      C.peach,
      221,
    ) +
      pencil(line(70, 170, 70, 84, 223, 0.8, 4), { width: 2.2, opacity: 0.5 }) +
      stroke(blob(circlePoints(124, 118, 6, 225, 10, 0.8)), { fill: C.ink, width: 1.6 }) +
      pencil(line(100, 170, 100, 130, 227, 0.8, 4), { width: 2, opacity: 0.35 }) +
      stroke(
        `M ${n(158)} ${n(84)} c 6 -10 22 -6 22 6 c 0 12 -22 24 -22 24 c 0 0 -22 -12 -22 -24 c 0 -12 16 -16 22 -6 Z`,
        { fill: C.blush, width: 2.4 },
      ) +
      stroke(blob(circlePoints(44, 52, 9, 229, 10, 1)), { fill: C.mint, width: 2 }) +
      stroke(line(44, 44, 44, 60, 231, 0.5, 2) + ' ' + line(36, 52, 52, 52, 233, 0.5, 2), {
        width: 1.6,
        opacity: 0.5,
      }),
  );
})();

// 11. İzinler: kalkan + onay
art['state-shield'] = (() => {
  const shield = [
    [100, 36],
    [156, 56],
    [150, 116],
    [100, 164],
    [50, 116],
    [44, 56],
  ];
  return scene(
    shape(shield, C.sky, 241) +
      pencil(`M ${n(76)} ${n(104)} L ${n(94)} ${n(124)} L ${n(128)} ${n(80)}`, { width: 5 }) +
      stroke(blob(circlePoints(150, 148, 16, 243, 12, 1.2)), { fill: C.mint, width: 2.4 }) +
      pencil(`M ${n(143)} ${n(148)} l ${n(5)} ${n(6)} l ${n(10)} ${n(-11)}`, { width: 3 }),
  );
})();

// — dekoratif karalamalar ---------------------------------------------------

const doodles = {};
doodles['star'] = scene(
  pencil(
    `M ${n(100)} ${n(28)} l ${n(9)} ${n(24)} l ${n(26)} ${n(3)} l ${n(-20)} ${n(18)} l ${n(6)} ${n(26)} l ${n(-21)} ${n(-14)} l ${n(-21)} ${n(14)} l ${n(6)} ${n(-26)} l ${n(-20)} ${n(-18)} l ${n(26)} ${n(-3)} Z`,
    { width: 3 },
  ),
);
doodles['arrow'] = scene(
  pencil(`M ${n(30)} ${n(140)} C ${n(60)} ${n(40)} ${n(130)} ${n(50)} ${n(166)} ${n(120)}`, { width: 3 }) +
    pencil(`M ${n(146)} ${n(112)} L ${n(166)} ${n(120)} L ${n(160)} ${n(98)}`, { width: 3 }),
);
doodles['sun'] = scene(
  stroke(blob(circlePoints(100, 100, 34, 251, 14, 1.6)), { fill: C.butter, width: 3 }) +
    [0, 45, 90, 135, 180, 225, 270, 315]
      .map((deg, i) => {
        const a = (deg / 180) * Math.PI;
        return stroke(line(100 + Math.cos(a) * 44, 100 + Math.sin(a) * 44, 100 + Math.cos(a) * 58, 100 + Math.sin(a) * 58, 253 + i, 1, 3), { width: 2.6 });
      })
      .join(''),
);
doodles['cloud'] = scene(
  stroke(
    `M ${n(52)} ${n(122)} C ${n(34)} ${n(122)} ${n(34)} ${n(92)} ${n(56)} ${n(92)} C ${n(58)} ${n(66)} ${n(96)} ${n(62)} ${n(104)} ${n(84)} C ${n(122)} ${n(70)} ${n(148)} ${n(84)} ${n(146)} ${n(102)} C ${n(170)} ${n(104)} ${n(168)} ${n(124)} ${n(146)} ${n(124)} Z`,
    { fill: C.paper, width: 2.8 },
  ),
);
doodles['sparkle'] = scene(
  [1, 0.6, 0.4]
    .map((k, i) => {
      const cx = [100, 150, 62][i];
      const cy = [92, 54, 60][i];
      const r = 26 * k;
      return pencil(
        `M ${n(cx)} ${n(cy - r)} Q ${n(cx + r * 0.2)} ${n(cy - r * 0.2)} ${n(cx + r)} ${n(cy)} Q ${n(cx + r * 0.2)} ${n(cy + r * 0.2)} ${n(cx)} ${n(cy + r)} Q ${n(cx - r * 0.2)} ${n(cy + r * 0.2)} ${n(cx - r)} ${n(cy)} Q ${n(cx - r * 0.2)} ${n(cy - r * 0.2)} ${n(cx)} ${n(cy - r)} Z`,
        { width: 2.6 },
      );
    })
    .join(''),
);
doodles['squiggle'] = scene(
  pencil(
    `M ${n(24)} ${n(110)} q ${n(14)} ${n(-26)} ${n(28)} 0 t ${n(28)} 0 t ${n(28)} 0 t ${n(28)} 0 t ${n(28)} 0`,
    { width: 3, opacity: 0.7 },
  ),
);

// — kâğıt dokusu ------------------------------------------------------------

const texture = (() => {
  const rand = mulberry32(999);
  let specks = '';
  for (let i = 0; i < 260; i++) {
    const x = rand() * 200;
    const y = rand() * 200;
    const r = 0.3 + rand() * 0.8;
    specks += `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${C.ink}" opacity="${n(0.08 + rand() * 0.1)}"/>`;
  }
  let fibers = '';
  for (let i = 0; i < 14; i++) {
    const x = rand() * 200;
    const y = rand() * 200;
    fibers += stroke(line(x, y, x + 10 + rand() * 22, y + (rand() * 2 - 1) * 6, 1000 + i, 0.8, 3), {
      color: C.ink,
      width: 0.7,
      opacity: 0.06,
    });
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">${specks}${fibers}</svg>\n`;
})();

// — yaz --------------------------------------------------------------------

await mkdir(OUT_DIR, { recursive: true });
await mkdir(DOODLE_DIR, { recursive: true });
await mkdir(TEXTURE_DIR, { recursive: true });

const entries = [];
for (const [name, svg] of Object.entries(art)) {
  await writeFile(path.join(OUT_DIR, `${name}.svg`), svg);
  entries.push([name, svg]);
}
for (const [name, svg] of Object.entries(doodles)) {
  await writeFile(path.join(DOODLE_DIR, `${name}.svg`), svg);
  entries.push([name, svg]);
}
await writeFile(path.join(TEXTURE_DIR, 'paper-grain.svg'), texture);

const ts = `// ÜRETİLMİŞ DOSYA — scripts/make-art.mjs tarafından yazılır, elle düzenlemeyin.
/* eslint-disable */
export const artSource = {
${entries.map(([name, svg]) => `  ${JSON.stringify(name)}: ${JSON.stringify(svg)},`).join('\n')}
} as const;

export const paperGrainSource = ${JSON.stringify(texture)};

export type ArtName = keyof typeof artSource;
`;
await writeFile(path.join(OUT_DIR, 'art.ts'), ts);

console.log(`make-art: ${Object.keys(art).length} illüstrasyon, ${Object.keys(doodles).length} karalama, 1 doku`);
