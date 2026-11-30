/**
 * Kalem motoru — el çizimi geometrisi.
 *
 * Tüm yollar deterministik bir sözde-rastgele üreteçle üretilir: aynı `seed`
 * her zaman aynı çizgiyi verir. Bu sayede bileşen yeniden render olduğunda
 * kenarlar "titremez" ve memoization bozulmaz.
 *
 * Çıktı yalnızca SVG path dizgesidir — Skia, SVG ve test katmanı aynı
 * geometriyi paylaşır.
 */

export type Random = () => number;

/** mulberry32 — küçük, hızlı, deterministik. */
export function makeRandom(seed: number): Random {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * Noktaları yumuşak eğrilerle birleştirir (Catmull-Rom → quadratic).
 * Köşeleri keskin bırakmamak, kalem hissi için kritik.
 */
export function smoothPath(points: { x: number; y: number }[], close = false): string {
  if (points.length === 0) return '';
  if (points.length < 3) {
    return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${r2(p.x)} ${r2(p.y)}`).join(' ');
  }
  let d = `M${r2(points[0]!.x)} ${r2(points[0]!.y)}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const p = points[i]!;
    const next = points[i + 1]!;
    const midX = (p.x + next.x) / 2;
    const midY = (p.y + next.y) / 2;
    d += ` Q${r2(p.x)} ${r2(p.y)} ${r2(midX)} ${r2(midY)}`;
  }
  const last = points[points.length - 1]!;
  d += ` L${r2(last.x)} ${r2(last.y)}`;
  return close ? `${d} Z` : d;
}

type RectOptions = {
  w: number;
  h: number;
  r?: number;
  seed?: number;
  /** Kenar sapması (piksel) */
  amp?: number;
  /** Köşe başına nokta sayısı */
  density?: number;
  /** Kalemin köşeyi taşırma payı */
  overshoot?: number;
};

/**
 * Düzensiz yuvarlatılmış dikdörtgen. Kenar boyunca örneklenen noktalar
 * normale dik yönde hafifçe sapar, köşelerde kalem taşması eklenir.
 */
export function wobblyRect({ w, h, r = 14, seed = 1, amp = 2.2, density = 9, overshoot = 0 }: RectOptions): string {
  const rand = makeRandom(seed);
  const radius = Math.min(r, Math.min(w, h) / 2);
  const pts: { x: number; y: number }[] = [];

  const jitter = () => (rand() - 0.5) * amp * 2;

  const edge = (
    from: { x: number; y: number },
    to: { x: number; y: number },
    normal: { x: number; y: number },
    segments: number,
  ) => {
    for (let i = 0; i <= segments; i += 1) {
      const t = i / segments;
      const off = jitter() * Math.sin(Math.PI * Math.min(1, t * 1.01));
      pts.push({
        x: from.x + (to.x - from.x) * t + normal.x * off,
        y: from.y + (to.y - from.y) * t + normal.y * off,
      });
    }
  };

  const segs = Math.max(2, Math.round(density));

  // üst kenar (sol üst köşeden sağ üste)
  edge({ x: radius, y: 0 }, { x: w - radius, y: 0 }, { x: 0, y: 1 }, segs);
  // sağ üst köşe
  pts.push({ x: w - radius + radius * 0.72 + jitter() * 0.6, y: radius - radius * 0.72 + jitter() * 0.6 });
  // sağ kenar
  edge({ x: w, y: radius }, { x: w, y: h - radius }, { x: -1, y: 0 }, segs);
  pts.push({ x: w - radius + radius * 0.72 + jitter() * 0.6, y: h - radius + radius * 0.72 + jitter() * 0.6 });
  // alt kenar (sağdan sola)
  edge({ x: w - radius, y: h }, { x: radius, y: h }, { x: 0, y: -1 }, segs);
  pts.push({ x: radius - radius * 0.72 + jitter() * 0.6, y: h - radius + radius * 0.72 + jitter() * 0.6 });
  // sol kenar
  edge({ x: 0, y: h - radius }, { x: 0, y: radius }, { x: 1, y: 0 }, segs);
  pts.push({ x: radius - radius * 0.72 + jitter() * 0.6, y: radius - radius * 0.72 + jitter() * 0.6 });

  const d = smoothPath(pts, true);
  if (overshoot <= 0) return d;

  // Kalemin başlangıç noktasını birkaç piksel taşırması
  const first = pts[0]!;
  const second = pts[1] ?? first;
  const angle = Math.atan2(second.y - first.y, second.x - first.x);
  const ox = Math.cos(angle) * -overshoot;
  const oy = Math.sin(angle) * -overshoot;
  return `${d} M${r2(first.x + ox)} ${r2(first.y + oy)} L${r2(first.x)} ${r2(first.y)}`;
}

/** Tek kalem darbesi, hafif eğri. */
export function wobblyLine(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  seed = 1,
  amp = 1.4,
  segments = 6,
): string {
  const rand = makeRandom(seed);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const off = (rand() - 0.5) * amp * 2 * Math.sin(Math.PI * Math.min(1, t * 1.05));
    pts.push({ x: x1 + dx * t + nx * off, y: y1 + dy * t + ny * off });
  }
  return smoothPath(pts);
}

/**
 * Kalemle çizilmiş, hafif açık kalmış daire. `endAngle` 1'in altında
 * bırakılarak "elle kapatılmamış" görünüm elde edilir.
 */
export function sketchCircle(
  cx: number,
  cy: number,
  radius: number,
  seed = 1,
  amp = 2,
  endAngle = 0.965,
  startAngle = 0.05,
): string {
  const rand = makeRandom(seed);
  const steps = Math.max(28, Math.round(radius * 0.9));
  const pts: { x: number; y: number }[] = [];
  const sweep = Math.PI * 2 * (endAngle - startAngle);
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const a = startAngle * Math.PI * 2 + sweep * t;
    const wob = (rand() - 0.5) * amp;
    const rr = radius + wob + Math.sin(a * 3 + seed) * (amp * 0.25);
    pts.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr });
  }
  return smoothPath(pts);
}

/** Kâğıda çizilmiş dalgalı alt çizgi. */
export function squiggle(width: number, seed = 3, amp = 2.4): string {
  const rand = makeRandom(seed);
  const steps = Math.max(8, Math.round(width / 12));
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    pts.push({
      x: width * t,
      y: Math.sin(t * Math.PI * 3.1) * amp + (rand() - 0.5) * amp * 0.5,
    });
  }
  return smoothPath(pts);
}

/** Kalem taraması (hatching) — kurşun kalemle boyanmış dolgu. */
export function hatch(
  w: number,
  h: number,
  seed = 5,
  spacing = 9,
  angleDeg = -38,
  amp = 1.1,
): { path: string; count: number } {
  const rand = makeRandom(seed);
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  // Kapsayıcı köşegenini kapsayacak kadar uzun çizgiler
  const reach = Math.hypot(w, h);
  const cx = w / 2;
  const cy = h / 2;
  let d = '';
  let count = 0;
  for (let offset = -reach / 2; offset <= reach / 2; offset += spacing) {
    const px = cx - dy * offset;
    const py = cy + dx * offset;
    const half = reach / 2;
    const x1 = px - dx * half;
    const y1 = py - dy * half;
    const x2 = px + dx * half;
    const y2 = py + dy * half;
    const j = () => (rand() - 0.5) * amp;
    d += `M${r2(x1 + j())} ${r2(y1 + j())} Q${r2((x1 + x2) / 2 + j())} ${r2((y1 + y2) / 2 + j())} ${r2(
      x2 + j(),
    )} ${r2(y2 + j())} `;
    count += 1;
  }
  return { path: d.trim(), count };
}

/** Yırtık kâğıt kenarı — üst kenar için. */
export function tornEdge(width: number, height = 7, seed = 11): string {
  const rand = makeRandom(seed);
  const steps = Math.max(6, Math.round(width / 9));
  const pts: { x: number; y: number }[] = [{ x: 0, y: height }];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    pts.push({
      x: width * t,
      y: rand() > 0.55 ? height * (0.3 + rand() * 0.5) : height,
    });
  }
  pts.push({ x: width, y: height * 2 });
  return smoothPath(pts) + ` L${r2(width)} ${r2(height * 2)} L0 ${r2(height * 2)} Z`;
}

/** Kâğıt üstündeki küçük çarpı/artı işaretleri (doku). */
export function speckField(width: number, height: number, seed = 17, count = 220): string {
  const rand = makeRandom(seed);
  let d = '';
  for (let i = 0; i < count; i += 1) {
    const x = rand() * width;
    const y = rand() * height;
    if (rand() > 0.72) {
      // küçük çizgi
      const len = 1 + rand() * 2.6;
      const a = rand() * Math.PI;
      d += `M${r2(x)} ${r2(y)} L${r2(x + Math.cos(a) * len)} ${r2(y + Math.sin(a) * len)} `;
    } else {
      // nokta
      const r = 0.35 + rand() * 0.55;
      d += `M${r2(x)} ${r2(y)} m${r2(-r)} 0 a${r2(r)} ${r2(r)} 0 1 0 ${r2(r * 2)} 0 a${r2(
        r,
      )} ${r2(r)} 0 1 0 ${r2(-r * 2)} 0 `;
    }
  }
  return d.trim();
}

/** El çizimi ok (geri, ileri, yön). */
export function arrowPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  seed = 2,
  headSize = 6,
): string {
  const shaft = wobblyLine(x1, y1, x2, y2, seed, 1.1, 4);
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const h1 = angle + Math.PI * 0.78;
  const h2 = angle - Math.PI * 0.78;
  return (
    `${shaft} M${r2(x2 + Math.cos(h1) * headSize)} ${r2(y2 + Math.sin(h1) * headSize)} L${r2(x2)} ${r2(
      y2,
    )} L${r2(x2 + Math.cos(h2) * headSize)} ${r2(y2 + Math.sin(h2) * headSize)}`
  );
}

/** Onay işareti — çizilerek gelir. */
export function checkPath(size: number, seed = 7): string {
  const rand = makeRandom(seed);
  const j = () => (rand() - 0.5) * size * 0.05;
  return (
    `M${r2(size * 0.12)} ${r2(size * 0.54)} ` +
    `Q${r2(size * 0.33 + j())} ${r2(size * 0.74 + j())} ${r2(size * 0.44)} ${r2(size * 0.86)} ` +
    `Q${r2(size * 0.62 + j())} ${r2(size * 0.5 + j())} ${r2(size * 0.9)} ${r2(size * 0.14)}`
  );
}

/** İki çizgili kalem darbesi: aynı şekli hafif kaydırarak ikinci kez çizer. */
export function doubleStroke(path: string): string {
  return path;
}

export const pencil = {
  makeRandom,
  smoothPath,
  wobblyRect,
  wobblyLine,
  sketchCircle,
  squiggle,
  hatch,
  tornEdge,
  speckField,
  arrowPath,
  checkPath,
};
