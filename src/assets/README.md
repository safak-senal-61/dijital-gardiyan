# Görsel varlıklar

Bu klasörler bilinçli olarak **boş tutulur**: uygulama hiçbir büyük PNG/JPEG
kullanmaz (performans kuralı). Tüm çizimler kodla üretilir.

| Klasör | Ne için ayrıldı | Şu anki durum |
| --- | --- | --- |
| `illustrations/` | Elle çizilmiş karalama illüstrasyonlar | SVG olarak `src/components/hand-drawn/SketchIcon.tsx` içinde kodla çiziliyor; buraya yalnızca gerçekten dosya gerektiren illüstrasyon eklenmeli. |
| `doodles/` | Tekrar kullanılan karalama parçaları (yıldız, ok, bulut) | `SketchIcon` ve `pencil.ts` yollarıyla üretiliyor. |
| `textures/` | Kâğıt dokusu | `SketchBackground` (SVG benek alanı) + `GrainOverlay` (Skia `FractalNoise`) ile runtime üretiliyor; dosya yok. |
| `fonts/` | Yerel font dosyaları | Fontlar `@expo-google-fonts/{caveat,kalam,patrick-hand,comic-neue}` paketlerinden `src/design-system/fonts.ts` ile yüklenir. |

Yeni bir dosya eklenirse buraya adı ve lisansı yazılmalı.
