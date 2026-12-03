"""Açılış ekranı arka planlarını üretir.

Kurallar:
  - Hiç daire, elips, leke veya logo benzeri şekil yok. Kullanıcı açılış
    ekranında yuvarlak bir leke gördüğünü bildirdi; bu yüzden yalnızca kâğıt
    dokusu, ince çizgiler ve kenarlarda küçük karalamalar kullanılıyor.
  - Her en-boy oranı için ayrı dosya: cihaz ne olursa olsun kenarda boşluk
    kalmadan (cover) ekranı kaplar.
  - Görsel kırpılmaya dayanıklı: önemli hiçbir öğe merkezde değil.
"""

from __future__ import annotations

import math
import random

from PIL import Image, ImageDraw, ImageFilter

PAPER = (250, 244, 233)
CREAM = (255, 249, 240)
SAND = (246, 236, 220)
INK = (42, 38, 34)

RATIOS = {
    "bg-9x16.jpg": (9, 16),
    "bg-9x18_5.jpg": (9, 18.5),
    "bg-9x19_5.jpg": (9, 19.5),
    "bg-9x21.jpg": (9, 21),
    "bg-3x4.jpg": (3, 4),
}

LONG_SIDE = 2400


def lerp(a: tuple[int, int, int], b: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gradient(w: int, h: int) -> Image.Image:
    """Yumuşak, yönlü kâğıt gradyanı: ortada açık, kenarlarda hafif koyu."""
    img = Image.new("RGB", (w, h), PAPER)
    top = Image.new("RGB", (1, h))
    px = top.load()
    for y in range(h):
        t = y / max(1, h - 1)
        # Üstte krem, alt üçte birde hafif kum tonu.
        base = lerp(CREAM, SAND, min(1.0, t * 1.05))
        px[0, y] = base
    img = top.resize((w, h), Image.BILINEAR)
    return img


def paper_grain(img: Image.Image, strength: int = 7) -> Image.Image:
    w, h = img.size
    rng = random.Random(4117)
    noise = Image.new("L", (w // 3, h // 3))
    noise.putdata([rng.randint(128 - strength, 128 + strength) for _ in range((w // 3) * (h // 3))])
    noise = noise.resize((w, h), Image.BILINEAR).filter(ImageFilter.GaussianBlur(0.6))
    return Image.blend(img, Image.merge("RGB", (noise, noise, noise)), 0.055)


def ruled_lines(draw: ImageDraw.ImageDraw, w: int, h: int, unit: float) -> None:
    """Çok soluk yatay çizgiler: defter hissi, dikkat çekmeyecek kadar hafif."""
    step = h / 26
    y = step
    alpha = 16
    while y < h:
        draw.line([(0, y), (w, y)], fill=(INK[0], INK[1], INK[2], alpha), width=max(1, int(unit)))
        y += step


def corner_scribbles(draw: ImageDraw.ImageDraw, w: int, h: int, unit: float, rng: random.Random) -> None:
    """Kenarlarda küçük, daire olmayan karalamalar: kısa çizgiler ve noktalar."""
    ink = (INK[0], INK[1], INK[2], 46)
    specs = [
        (0.10, 0.06, 0.10, -1),
        (0.86, 0.09, 0.08, 1),
        (0.14, 0.93, 0.09, 1),
        (0.84, 0.90, 0.10, -1),
    ]
    for cx, cy, length, direction in specs:
        x = w * cx
        y = h * cy
        for i in range(3):
            off = (i - 1) * 7 * unit
            draw.line(
                [
                    (x + off, y - length * h * 0.5 * 0.18),
                    (x + off + direction * length * w * 0.35, y + length * h * 0.5 * 0.18),
                ],
                fill=ink,
                width=max(1, int(2 * unit)),
            )
        for _ in range(4):
            dx = rng.uniform(-1, 1) * length * w * 0.4
            dy = rng.uniform(-1, 1) * length * h * 0.4
            r = max(1.0, 1.6 * unit)
            draw.rectangle([x + dx - r, y + dy - r, x + dx + r, y + dy + r], fill=(INK[0], INK[1], INK[2], 38))


def margin_ticks(draw: ImageDraw.ImageDraw, w: int, h: int, unit: float) -> None:
    """Sol kenarda minik ölçek çentikleri."""
    x = w * 0.055
    for i in range(9):
        y = h * (0.30 + i * 0.05)
        length = w * (0.018 if i % 3 == 0 else 0.010)
        draw.line([(x, y), (x + length, y)], fill=(INK[0], INK[1], INK[2], 40), width=max(1, int(2 * unit)))


def build(ratio_w: float, ratio_h: float) -> Image.Image:
    if ratio_h >= ratio_w:
        h = LONG_SIDE
        w = int(round(h * ratio_w / ratio_h))
    else:
        w = LONG_SIDE
        h = int(round(w * ratio_h / ratio_w))

    img = gradient(w, h).convert("RGBA")
    unit = max(1.0, w / 1080)

    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    ruled_lines(draw, w, h, unit)
    margin_ticks(draw, w, h, unit)
    corner_scribbles(draw, w, h, unit, random.Random(int(ratio_h * 100)))
    img = Image.alpha_composite(img, layer)

    img = paper_grain(img.convert("RGB"))
    return img


def main() -> None:
    from pathlib import Path

    out = Path(__file__).resolve().parent.parent / "assets" / "splash"
    out.mkdir(parents=True, exist_ok=True)
    for name, (rw, rh) in RATIOS.items():
        img = build(float(rw), float(rh))
        path = out / name
        img.save(path, quality=89, optimize=True, progressive=True)
        print(f"{name}: {img.size[0]}x{img.size[1]} -> {path.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
