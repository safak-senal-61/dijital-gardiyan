"""
Dijital Gardiyan — açılış ekranı arka planı üreteci.

Açılış ekranında logo veya yazı yok. Yalnızca uygulamanın kâğıt dokusuna uyan,
cihaz oranına göre üretilmiş yumuşak bir fon var: krem kâğıt, pastel ışık
lekeleri, ince kalem karalamaları. Kullanıcının kendi görseli bu fonun üzerine
tam görünecek şekilde (kırpılmadan) yerleştirilir.

Çıktılar assets/splash/ altına yazılır:
  bg-9x16.jpg, bg-9x18_5.jpg, bg-9x19_5.jpg, bg-9x21.jpg, bg-3x4.jpg
  splash-bg.jpg  (native splash için, 9:19,5)
"""

import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "splash"
OUT.mkdir(parents=True, exist_ok=True)

CREAM_TOP = (250, 244, 233)
CREAM_BOTTOM = (245, 236, 224)
LAVENDER = (230, 219, 250)
MINT = (214, 239, 220)
BUTTER = (251, 239, 182)
PEACH = (250, 224, 200)
INK = (42, 38, 34)
ACCENT = (79, 70, 200)


def vertical_gradient(w: int, h: int) -> Image.Image:
    base = Image.new("RGB", (1, h))
    px = base.load()
    for y in range(h):
        t = y / max(1, h - 1)
        px[0, y] = tuple(
            int(CREAM_TOP[i] * (1 - t) + CREAM_BOTTOM[i] * t) for i in range(3)
        )
    return base.resize((w, h), Image.BICUBIC)


def blob(w: int, h: int, cx: float, cy: float, rx: float, ry: float, color, alpha: int) -> Image.Image:
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    draw.ellipse(
        [cx - rx, cy - ry, cx + rx, cy + ry],
        fill=(color[0], color[1], color[2], alpha),
    )
    return layer.filter(ImageFilter.GaussianBlur(radius=max(rx, ry) * 0.55))


def wobbly_circle(d: ImageDraw.ImageDraw, cx, cy, r, wobble=0.08, width=2, fill=None, rng=None):
    rng = rng or random
    pts = []
    steps = 64
    for i in range(steps):
        a = 2 * math.pi * i / steps
        rr = r * (1 + rng.uniform(-wobble, wobble))
        pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr))
    d.polygon(pts, outline=fill, width=width)


def sparkle(d: ImageDraw.ImageDraw, cx, cy, size, fill, width=2):
    d.line([(cx - size, cy), (cx + size, cy)], fill=fill, width=width)
    d.line([(cx, cy - size), (cx, cy + size)], fill=fill, width=width)


def squiggle(d: ImageDraw.ImageDraw, x0, y0, length, amp, steps, fill, width=2):
    pts = []
    for i in range(steps):
        t = i / (steps - 1)
        pts.append((x0 + t * length, y0 + math.sin(t * math.pi * 3) * amp))
    d.line(pts, fill=fill, width=width, joint="curve")


def arc_dots(d: ImageDraw.ImageDraw, cx, cy, r, a0, a1, fill, count=14, size=2):
    for i in range(count):
        a = a0 + (a1 - a0) * i / (count - 1)
        x = cx + math.cos(a) * r
        y = cy + math.sin(a) * r
        d.ellipse([x - size, y - size, x + size, y + size], fill=fill)


def paper_grain(img: Image.Image, strength: int = 10) -> Image.Image:
    w, h = img.size
    rng = random.Random(7)
    noise = Image.new("L", (w // 2, h // 2))
    noise.putdata([128 + rng.randint(-strength, strength) for _ in range((w // 2) * (h // 2))])
    noise = noise.resize((w, h), Image.BICUBIC)
    grain = Image.merge("RGB", (noise, noise, noise))
    return Image.blend(img, grain, 0.06)


def build(w: int, h: int, seed: int, name: str) -> None:
    rng = random.Random(seed)
    img = vertical_gradient(w, h).convert("RGBA")

    # Yumuşak pastel ışık lekeleri — ekranın üst ve alt köşelerinde.
    img = Image.alpha_composite(img, blob(w, h, w * 0.18, h * 0.10, w * 0.55, h * 0.18, LAVENDER, 120))
    img = Image.alpha_composite(img, blob(w, h, w * 0.92, h * 0.28, w * 0.45, h * 0.16, MINT, 105))
    img = Image.alpha_composite(img, blob(w, h, w * 0.10, h * 0.80, w * 0.50, h * 0.16, PEACH, 95))
    img = Image.alpha_composite(img, blob(w, h, w * 0.86, h * 0.95, w * 0.45, h * 0.14, BUTTER, 85))
    img = Image.alpha_composite(img, blob(w, h, w * 0.50, h * 0.52, w * 0.42, h * 0.22, (255, 255, 255), 70))

    doodles = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(doodles)
    unit = min(w, h) / 1000.0
    ink_soft = (42, 38, 34, 46)
    ink_faint = (42, 38, 34, 28)
    accent_soft = (79, 70, 200, 40)

    # Üstte geniş, soluk bir yay ve noktalar.
    d.arc(
        [w * 0.05, -h * 0.10, w * 1.05, h * 0.22],
        start=200, end=340, fill=ink_faint, width=max(1, int(2 * unit)),
    )
    arc_dots(d, w * 0.5, h * 0.055, w * 0.36, math.radians(205), math.radians(335), ink_faint, 18, int(2 * unit))

    # Sol alt: küçük güneş ve ışınlar.
    sun_cx, sun_cy, sun_r = w * 0.16, h * 0.70, min(w, h) * 0.055
    d.ellipse([sun_cx - sun_r, sun_cy - sun_r, sun_cx + sun_r, sun_cy + sun_r], outline=ink_soft, width=max(1, int(2 * unit)))
    for k in range(8):
        a = math.radians(k * 45 + 12)
        x1 = sun_cx + math.cos(a) * sun_r * 1.45
        y1 = sun_cy + math.sin(a) * sun_r * 1.45
        x2 = sun_cx + math.cos(a) * sun_r * 2.0
        y2 = sun_cy + math.sin(a) * sun_r * 2.0
        d.line([(x1, y1), (x2, y2)], fill=ink_soft, width=max(1, int(2 * unit)))

    # Sağ üst: küçük bulut karalaması.
    cloud_cx, cloud_cy, cr = w * 0.80, h * 0.16, min(w, h) * 0.05
    for i, (dx, dy, rr) in enumerate([(-1.1, 0.2, 0.75), (0, -0.15, 1.0), (1.15, 0.15, 0.8)]):
        d.arc(
            [cloud_cx + dx * cr - rr * cr, cloud_cy + dy * cr - rr * cr,
             cloud_cx + dx * cr + rr * cr, cloud_cy + dy * cr + rr * cr],
            start=190, end=350, fill=ink_soft, width=max(1, int(2 * unit)),
        )

    # Dağınık yıldızlar / kıvılcımlar.
    for _ in range(9):
        x = rng.uniform(w * 0.06, w * 0.94)
        y = rng.uniform(h * 0.05, h * 0.95)
        if h * 0.28 < y < h * 0.72 and w * 0.18 < x < w * 0.82:
            continue
        sparkle(d, x, y, rng.uniform(4, 11) * unit * 2, ink_faint, max(1, int(1.5 * unit)))

    # Alt bölgede hafif dalgalı çizgiler.
    squiggle(d, w * 0.10, h * 0.90, w * 0.45, 8 * unit, 40, ink_faint, max(1, int(2 * unit)))
    squiggle(d, w * 0.52, h * 0.935, w * 0.36, 6 * unit, 34, accent_soft, max(1, int(2 * unit)))

    img = Image.alpha_composite(img, doodles)

    # Yumuşak vinyet: kenarlar hafifçe koyulaşır, ortası aydınlık kalır.
    vignette = Image.new("L", (w // 4, h // 4), 0)
    vd = ImageDraw.Draw(vignette)
    vd.ellipse([-w * 0.10, -h * 0.06, w * 0.35, h * 0.31], fill=42)
    vignette = vignette.filter(ImageFilter.GaussianBlur(radius=min(w, h) / 22))
    vignette = vignette.resize((w, h), Image.BICUBIC)
    shade = Image.new("RGBA", (w, h), (208, 196, 178, 255))
    shade.putalpha(vignette)
    img = Image.alpha_composite(img, shade)

    flat = paper_grain(img.convert("RGB"), 9)
    flat.save(OUT / name, quality=90, optimize=True, progressive=True)
    print("yazıldı", OUT / name, flat.size)


VARIANTS = [
    (1080, 1920, "bg-9x16.jpg"),      # 9:16 — küçük/orta telefonlar
    (1080, 2220, "bg-9x18_5.jpg"),    # 9:18,5
    (1080, 2340, "bg-9x19_5.jpg"),    # 9:19,5 — yaygın Android
    (1080, 2520, "bg-9x21.jpg"),      # 9:21 — uzun ekranlar
    (1536, 2048, "bg-3x4.jpg"),       # tablet
]

for index, (w, h, name) in enumerate(VARIANTS):
    build(w, h, 100 + index, name)

# Native splash için tek dosya: 9:19,5 (cover ile tüm telefonları kaplar).
Image.open(OUT / "bg-9x19_5.jpg").save(ROOT / "assets" / "splash-bg.jpg", quality=90, optimize=True, progressive=True)
print("yazıldı", ROOT / "assets" / "splash-bg.jpg")
