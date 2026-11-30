# Hand-Drawn Tasarım Sistemi

Kâğıda kurşun kalemle çizilmiş hissi veren arayüz. Tüm çizimler kodla üretilir;
depoda tek bir büyük PNG/JPEG yok.

## 1. Teknoloji dağılımı

| Katman | Araç | Nerede |
| --- | --- | --- |
| Düzen, metin, dokunma | React Native (`View`, `Text`, `Pressable`) | Her yerde |
| Organik kenar, karalama, ikon, grafik | `react-native-svg` | `SketchFrame`, `SketchIcon`, `SketchChart`, `SketchBackground` |
| Kâğıt greni | `@shopify/react-native-skia` (`FractalNoise`) | Sadece `GrainOverlay.native.tsx` (web'de `null`) |
| Animasyon | `react-native-reanimated` | Basma, çizilerek gelme, sayfa geçişi, başarı |
| Jest | `react-native-gesture-handler` | `SketchBottomSheet` sürükleme |
| Font | `expo-font` + `@expo-google-fonts/*` | `app/_layout.tsx` |

"Her şeyi Skia ile çizme" kuralı: Skia yalnızca piksellerin üretildiği gren
katmanında kullanılır. Metin ve düzen Skia içine gömülmez, böylece erişilebilirlik,
seçim ve düşük donanımlı cihaz performansı korunur.

## 2. Fontlar

| Rol | Font | Kullanım |
| --- | --- | --- |
| `display` | Caveat 700 | Ekran başlıkları, hero sayı |
| `heading` | Kalam 700 | Bölüm başlıkları, kart başlıkları |
| `number` | Kalam 400 | Sayaçlar, süreler |
| `body` | Patrick Hand 400 | Normal metin, buton yazısı |
| `label` | Comic Neue 700 | Küçük büyük harf etiketler |

`src/design-system/fonts.ts` içinde 10 ağırlık tanımlı (Caveat 400/600/700,
Kalam 300/400/700, Patrick Hand 400, Comic Neue 400/400 italic/700). Yeni font
eklemek için `fontAssets` ve `fontFamily` haritalarına bir satır yeter.

## 3. Token'lar

`src/design-system/tokens.ts`

- Paletler: `paper` (açık) ve `ink` (koyu). Kâğıt `#FAF4E9`, kart `#FFFCF5`,
  mürekkep `#2A2622`, vurgu `#4F46C8`, pastel tonlar `lavender / mint / butter /
  blush / sky / peach`.
- `spacing` (4 tabanlı), `radii` (12–28), `stroke.base = 1.8`, `stroke.bold = 2.6`.
- `wobble`: kart 2.4 px, buton 1.6 px, çizgi 0.8 px sapma.
- `shadow`: sert offset (2, 3), bulanıklık 0 — kâğıt üstünde duran kalem hissi.
- `durations`: press 120 ms, draw 520 ms, page 260 ms.
- `seeds`: her bileşen türü için sabit tohum; aynı tohum aynı çizgiyi üretir.

Tipografi ölçeği `typography.ts`: display 46, title 34, heading 22, body 17,
label 11 (büyük harf, 1.5 letter-spacing), numberHero 44.

## 4. Kalem motoru (`pencil.ts`)

`mulberry32(seed)` deterministik PRNG. Üretilenler:

- `wobblyRect(w, h, radius, seed, amp)` → yuvarlatılmış ama hafifçe sapan kapalı yol
- `wobblyLine`, `sketchCircle`, `squiggle`, `hatch` (tarama), `tornEdge` (yırtık
  kenar), `speckField` (kâğıt benekleri), `arrowPath`, `checkPath`

Aynı `seed` her render'da aynı yolu verir; bu yüzden `useMemo` ile bir kez
hesaplanır ve kaydırmada yeniden üretilmez.

## 5. Motion (`motion.ts`)

- `usePress(disabled, rotate)` — 0.965 ölçek + 1.6 px içe gömülme, `withSpring`.
- `useFloat` — kartın nefes alması (opsiyonel, 2 sn).
- `useDrawIn` — `strokeDashoffset` ile çizilerek gelme (`AnimatedPath`).
- `usePop` — başarı animasyonu (ölçek 0.6 → 1.08 → 1).
- `useEnter(visible, 'center' | 'bottom')` — modal ve sheet girişi.
- `haptic()` — `expo-haptics` varsa hafif titreşim, yoksa sessiz geçer.

Tüm animasyonlar Reanimated worklet'lerinde, UI thread'de çalışır; JS thread'i
meşgulken bile basma geri bildirimi gecikmez.

## 6. Bileşenler (`src/components/hand-drawn/`)

| Bileşen | Öne çıkan prop'lar | Not |
| --- | --- | --- |
| `SketchFrame` | `width, height, seed, radius, fill, hatch, ink` | Ortak SVG çerçeve; çift çizgi + tarama. Benzersiz `clipPath` id'si üretir. |
| `SketchCard` | `tone, rotate, tape, hatch, onPress, padding` | Pastel zemin, bant şeridi, ezilme animasyonu. |
| `SketchButton` | `variant (primary/paper/outline/ghost/danger), size, icon, loading, fullWidth` | 40/52/60 pt yükseklik; yükleniyor durumunda `ActivityIndicator`. |
| `SketchInput` | `label, error, secure, value/onChangeText` | Odaklanınca mürekkep koyulaşır + tarama belirir; şifre göster/gizle 44 pt. |
| `SketchCheckbox` | `checked, onChange, label` | Tik işareti çizilerek gelir. |
| `SketchSwitch` | `value, onChange, label` | 54×30, yaylı topuz. |
| `SketchProgressBar` | `value, tone, label, valueLabel` | Taranmış dolgu, animasyonlu genişlik. |
| `SketchNavigationBar` | `title, onBack, right` | Üst çubuk, geri oku el çizimi. |
| `SketchTabBar` | `state, descriptors, navigation` | Yırtık üst kenar, aktif sekmede dalgalı alt çizgi, rozet. |
| `SketchIcon` | `name, size, color, strokeWidth` | 38 karalama glif (ev, kalp, kilit, grafik, alev…), viewBox 24. |
| `SketchModal` | `visible, title, onClose, children` | Ortada kâğıt kart, karartma. |
| `SketchBottomSheet` | `visible, onClose, children` | Sürükleyerek kapanır (`Gesture.Pan` + `runOnJS`). |
| `SketchBackground` | `grid, speckle, seed` | Kâğıt zemini: benek SVG + gren + isteğe bağlı ızgara. |
| `SketchBadge` | `label, tone, icon` | Küçük etiket. |
| `SketchChart` | `variant (bars/line/donut), data, height` | Eksenler de el çizimi; bar'lar hafif eğik. |
| `SketchRing` | `progress, size, thickness` | Dairesel ilerleme (rapor özeti). |
| `SketchSkeleton` | `width, height, lines` | Yükleniyor iskeleti + `SketchDivider`. |
| `Illustration` | `name, size, opacity` | `SvgXml` ile çizilen SVG illüstrasyon; `name` üretilen kayıt dosyasından gelir. |
| `AiArt` | `name, size, opacity` | Yapay zekâ ile üretilmiş sahne (PNG); `ai-guardian`, `ai-focus`, `ai-challenge`. |

Tümü `React.memo` ile sarılıdır; ölçüm `useMeasured()` ile `onLayout` üzerinden
bir kez alınır, çerçeve o ölçüyle çizilir.

## 7. Kullanım kuralları

1. Renk ve ölçü asla elle yazılmaz; `useDesign()` üzerinden gelir.
2. Yeni bir yüzey gerekiyorsa önce `SketchCard` + `SketchFrame` ile kurulur.
3. Metin `numberOfLines` ile kırpılmaz; sığmayan metin için kart yüksekliği büyür.
4. Animasyon yalnızca anlamlı geri bildirim için: basma, giriş, tamamlanma.
5. Dokunma hedefi en az 44×44 pt (audit ile doğrulandı).
6. Büyük raster görsel eklenmez. İllüstrasyonlar SVG'dir ve `node scripts/make-art.mjs` ile üretilir.

## 8. İllüstrasyon ve doku üretimi

Tüm görseller kodla üretilir; elle çizilmiş hissini `pencil.ts` ile aynı mantık
(mulberry32 + hafif titrek yollar + tarama) verir. Raster dosya yoktur, bu yüzden
Android'de ölçekleme bulanıklığı oluşmaz ve paket boyutu artmaz.

```
node scripts/make-art.mjs   # veya: npm run art
```

Üretim çıktısı:

| Klasör | İçerik |
| --- | --- |
| `src/assets/illustrations/` | 11 sahne: `onboarding-shield`, `onboarding-time`, `onboarding-goal`, `onboarding-trophy`, `onboarding-lock`, `mascot-guardian`, `auth-door`, `state-shield`, `state-chart`, `state-focus`, `state-trophy` |
| `src/assets/doodles/` | 6 karalama: `star`, `arrow`, `sun`, `cloud`, `sparkle`, `squiggle` |
| `src/assets/textures/` | `paper-grain` (kâğıt grenli arka plan) |
| `src/assets/illustrations/art.ts` | Otomatik üretilen kayıt: `artSource`, `paperGrainSource`, `ArtName` |

Ek olarak üç sahne yapay zekâ ile üretildi (`src/assets/illustrations/ai/`):
720 px'e küçültülmüş, 64 renge indirgenmiş PNG (60–90 KB). Palet aynı (krem kâğıt,
lavanta, nane, tereyağı, pudra, gök mavisi) ve `AiArt` bileşeniyle kullanılır.

Script deterministiktir (sabit tohumlar), yani aynı komut aynı dosyaları üretir;
çıktı dosyaları repoya dahildir. `Illustration` bileşeni SVG metnini `SvgXml` ile
belleğe alınmış biçimde basar, `size` prop'u ile ölçeklenir.

Kullanım yerleri: karşılama akışının 5 slaytı, `EmptyState` (kullanım, kilitler,
uygulamalar, odak, görevler, ana sayfa, raporlar), profil avatarı, giriş ekranı,
izin ekranı, hedef düzenleyici ve ana sayfadaki gardiyan notu.

## 9. Fontların web'e gömülmesi

Kısıtlı ortamlarda (CSP `sandbox`) `expo-font` dosyaları ağdan çekemiyor ve metin
sistem fontuna düşüyordu. Çözüm iki parçalı:

1. `pyftsubset` ile her yüz Latin + Türkçe karakter alt kümesine indirilip woff2
   yazıldı: `src/assets/fonts/web/*.woff2` (10 dosya, toplam 244 KB).
2. `scripts/postexport.mjs` bu dosyaları `index.html` içine `@font-face` + data URI
   olarak gömüyor; aile adları web'de `-hd` ekli (`Caveat_700Bold-hd`) ki expo-font'un
   yüklenemeyen kayıtlarıyla çakışmasın.

Native tarafta değişiklik yoktur: orada `@expo-google-fonts` paketlerindeki ttf'ler
Metro ile paketlenir.

## 10. Erişilebilirlik ve performans

- Her etkileşimli bileşen `accessibilityRole`, `accessibilityLabel` ve
  `accessibilityState` verir; ikonlar `accessible={false}`.
- `SketchBackground` memoized; `grid`/`hatch` gibi ağır katmanlar isteğe bağlı.
- Skia greni yalnızca native'de ve düşük opaklıkta; cihaz desteklemiyorsa
  bileşen sessizce hiçbir şey çizmez.
- Gölge `shadowRadius: 0` + `elevation` ile verilir; Android'de ekstra katman yok.
