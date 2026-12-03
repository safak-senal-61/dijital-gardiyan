#!/usr/bin/env python3
"""Açılış ekranı görsellerini üretir.

Kullanıcının çizimi (assets/splash-source.jpg) hiçbir cihazda kırpılmaz:
her en-boy oranı için, çizim ekrana "contain" yerleştirilir; artan bantlar
aynı çizimin bulanıklaştırılmış, kâğıt tonuna çekilmiş hâliyle doldurulur.
Böylece ekran kenardan kenara kaplanır, ama çizimin hiçbir yeri kesilmez.
"""

from pathlib import Path

from PIL import Image, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "splash-art.jpg"
OUT = ROOT / "assets" / "splash"

# (dosya adı, genişlik, yükseklik)
TARGETS = [
    ("splash-9x16.jpg", 1080, 1920),
    ("splash-9x18_5.jpg", 1080, 2220),
    ("splash-9x20.jpg", 1080, 2400),
    ("splash-9x19_5.jpg", 1080, 2340),
    ("splash-9x21.jpg", 1080, 2520),
    ("splash-3x4.jpg", 1536, 2048),
]

PAPER = (250, 244, 233)


def cover(img: Image.Image, w: int, h: int) -> Image.Image:
    scale = max(w / img.width, h / img.height)
    resized = img.resize((round(img.width * scale), round(img.height * scale)), Image.LANCZOS)
    left = (resized.width - w) // 2
    top = (resized.height - h) // 2
    return resized.crop((left, top, left + w, top + h))


def build(src: Image.Image, w: int, h: int) -> Image.Image:
    # Arka plan: aynı çizimin taşan, yoğun bulanık ve kâğıda çekilmiş hâli.
    bg = cover(src, w, h).filter(ImageFilter.GaussianBlur(radius=max(w, h) * 0.045))
    bg = ImageEnhance.Brightness(bg).enhance(1.12)
    bg = ImageEnhance.Color(bg).enhance(0.55)
    wash = Image.new("RGB", (w, h), PAPER)
    bg = Image.blend(bg, wash, 0.34)

    # Ön plan: çizim, en-boy oranı korunarak tamamı görünecek şekilde.
    scale = min(w / src.width, h / src.height)
    fg = src.resize((round(src.width * scale), round(src.height * scale)), Image.LANCZOS)
    fg = ImageEnhance.Sharpness(fg).enhance(1.12)

    canvas = bg.copy()
    # Çizimin arkasına çok hafif bir kâğıt halesi: kenarlar sert kesilmesin.
    halo = Image.new("RGBA", (fg.width + 96, fg.height + 96), PAPER + (255,))
    halo = halo.filter(ImageFilter.GaussianBlur(26))
    canvas.paste(
        halo,
        ((w - halo.width) // 2, (h - halo.height) // 2),
        halo,
    )
    canvas.paste(fg, ((w - fg.width) // 2, (h - fg.height) // 2))
    return canvas


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    src = Image.open(SRC).convert("RGB")
    for name, w, h in TARGETS:
        img = build(src, w, h)
        path = OUT / name
        img.save(path, "JPEG", quality=88, optimize=True, progressive=True)
        print(f"{path.relative_to(ROOT)}  {w}x{h}  {path.stat().st_size // 1024} KB")

    # Eski, düz kâğıt arka planlar artık kullanılmıyor.
    for old in ["bg-9x16.jpg", "bg-9x18_5.jpg", "bg-9x19_5.jpg", "bg-9x21.jpg", "bg-3x4.jpg"]:
        p = OUT / old
        if p.exists():
            p.unlink()
            print("silindi", p.relative_to(ROOT))


if __name__ == "__main__":
    main()
