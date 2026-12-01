# Faz 1 — Hand-Drawn UI Yeniden Tasarım Raporu

Tarih: 30 Kasım 2026 · Sürüm: Faz 1 (Temel Altyapı) · Kapsam: arayüzün tamamı

Bu rapor, ilk sürümün reddedilmesinin ardından yapılan tam yeniden tasarımı
belgeler. Ölçüt tek: uygulamadaki hiçbir özellik sahte veya yalnızca görsel
amaçlı değil. Çalışmayan her şey aşağıda "tamamlanmayan" başlığı altında.

## 1. Tamamlanan özellikler

**Tasarım sistemi**

- `src/design-system` altında token'lar (iki palet, boşluk, yarıçap, sapma,
  çizgi kalınlığı, gölge, süre, tohum), tipografi ölçeği, 10 font ağırlığı,
  deterministik kalem motoru, motion kancaları ve tema sağlayıcı.
- Kalem motoru mulberry32 PRNG ile çalışır: aynı `seed` her zaman aynı eğriyi
  üretir, bu yüzden çizimler `useMemo` ile bir kez hesaplanır.
- Koyu tema (`ink`) da tanımlı; `paper` varsayılan.

**Bileşenler (14 zorunlu + 3 yardımcı, hepsi `memo`)**

`SketchButton`, `SketchCard`, `SketchInput`, `SketchCheckbox`, `SketchSwitch`,
`SketchProgressBar`, `SketchNavigationBar`, `SketchTabBar`, `SketchIcon` (38 glif),
`SketchModal`, `SketchBottomSheet`, `SketchBackground`, `SketchBadge`,
`SketchChart` (bar/çizgi/halka) + `SketchFrame`, `SketchRing`, `SketchSkeleton`.

Teknoloji dağılımı bilinçli: düzen ve metin normal React Native bileşenleri,
organik kenarlar `react-native-svg`, kâğıt greni yalnızca native'de Skia
`FractalNoise`. Hiçbir şey tek başına Skia'ya bağlı değil; web önizlemesi de
aynı bileşenlerle çalışıyor.

**Ekranlar (13 rota yeniden yazıldı)**

| Rota | Durum |
| --- | --- |
| `/welcome`, `/goal` (onboarding) | 5 slayt, ilerleme çizgisi, hedef seçimi kaydediliyor |
| `/sign-in`, `/sign-up` | Supabase yapılandırılmadıysa açık uyarı; "hesapsız devam" |
| `/home` | Günlük süre, hedefe kalan, kazanılan zaman, haftalık grafik, hızlı işlemler |
| `/usage` | Kategori halkası, uygulama listesi, saatlik dağılım |
| `/focus` | Süre seçimi, geri sayım, engelleme durumu dürüstçe raporlanıyor |
| `/challenges` | Katılım kapalıyken boş durum + devre dışı buton |
| `/profile` | Dil/tema, hedef, izinler, hesap işlemleri (yapılandırılmadıysa mesaj) |
| `/limits` | Uygulama seçimi, saat aralığı, odak kilidi |
| `/reports` | Haftalık toplam, hedefte geçen gün, grafikler, uygulama kırılımı |
| `/goal-editor` | Hedef 8 seçenekten seçilir ve kalıcı saklanır |
| `/permissions` | Platforma göre gerçek izin yönlendirmesi |

**Dürüstlük kuralları (kodda zorunlu)**

- `reports.tsx` içindeki uydurma "geçen hafta" hesabı kaldırıldı; yalnızca cihazda
  saklanan günler çiziliyor, eksik gün varsa grafik kısaltılıyor ve bunu yazan
  bir not gösteriliyor.
- Demo veri her yerde `DEMO VERİ` etiketiyle işaretli.
- Profil, e-posta yoksa "Misafir kullanıcı" yazar; isim uydurulmaz.
- Odak oturumu gerçek engelleme aktif değilse başarılı sayılmıyor.
- XP istemciden gönderilmiyor, `award_xp` sunucuda hesaplıyor.

**i18n**

- TR/EN sözlüklerinde eksik anahtar kalmadı: `auth.notConfigured`,
  `onboarding.permission*`, `profile.guest`, `limits.*`, `challenges.unavailable`,
  `reports.*`, `usage.cat.*`, `common.day/week/month` eklendi. Tarayıcıda
  "COMMON.DAY" gibi ham anahtar görünmediği doğrulandı.

## 2. Oluşturulan dosyalar

```
src/design-system/tokens.ts        renk, boşluk, yarıçap, sapma, süre, tohum
src/design-system/fonts.ts         10 font ağırlığı + rol haritası
src/design-system/typography.ts    tipografi ölçeği
src/design-system/pencil.ts        mulberry32 + wobblyRect/hatch/speck/tornEdge
src/design-system/motion.ts        usePress/useFloat/useDrawIn/usePop/useEnter
src/design-system/theme.tsx        DesignProvider, useDesign, pastelColor
src/design-system/useMeasured.ts   onLayout ölçümü
src/design-system/index.ts         barrel

src/components/hand-drawn/         SketchFrame + 14 zorunlu bileşen + Ring/Skeleton
src/components/hand-drawn/index.ts
src/components/layout/Screen.tsx   Screen, SectionTitle, StatTile
src/components/layout/Bits.tsx     IconButton, ListRow, AppUsageRow, EmptyState, DemoTag, LinkAction

app/reports.tsx                    yeniden yazıldı (uydurma veri kaldırıldı)
app/goal-editor.tsx                yeniden yazıldı

docs/HAND-DRAWN-DESIGN.md          tasarım sistemi referansı
docs/PHASE-1-REDESIGN-REPORT.md    bu rapor
src/assets/README.md               neden boş olduğunun açıklaması
```

## 3. Değiştirilen dosyalar

- `app/_layout.tsx` — font yükleme (`useFonts`), `DesignProvider`, belge dili senkronu.
- `app/(tabs)/_layout.tsx` — `SketchTabBar`, yırtık kenar.
- `app/(tabs)/home|usage|focus|challenges|profile.tsx` — tamamen yeni bileşenlerle.
- `app/(onboarding)/welcome|goal.tsx`, `app/(auth)/sign-in|sign-up.tsx`.
- `app/permissions.tsx`, `app/limits.tsx`.
- `src/store/useSettingsStore.ts` — tema tipi `@/design-system/tokens`'tan.
- `src/i18n/locales/tr.json`, `en.json` — yeni anahtarlar.
- `README.md`, `docs/ARCHITECTURE.md` — yeni klasör yapısı ve teknoloji dağılımı.
- `package.json` — Skia, Kalam, Comic Neue eklendi; kullanılmayan Nunito çıkarıldı;
  `export:web` betiği `scripts/postexport.mjs` ile göreli yolları üretiyor.
- `src/store/safeStorage.ts` — depolama engelliyse bellek içi yedek.
- `src/lib/supabase.ts`, üç zustand mağazası — `safeStorage` kullanıyor.
- `app/+not-found.tsx` — bilinmeyen yolları girişe yönlendiriyor.

Silinenler: `src/theme/`, `src/components/sketch/`, `src/components/ui/`,
`src/components/charts/` (tüm ekranlar yeni sisteme taşındıktan sonra).

## 4. Kullanılan paketler

| Paket | Sürüm | Rol |
| --- | --- | --- |
| `@shopify/react-native-skia` | 2.14.0 | Kâğıt greni (yalnızca native) |
| `react-native-svg` | 15.16.0 | Organik kenarlar, ikonlar, grafikler |
| `react-native-reanimated` | 4.7.1 | Basma, çizilme, geçiş animasyonları |
| `react-native-gesture-handler` | 3.3.0 | Bottom sheet sürükleme |
| `expo-font` | 58.0.12 | Font yükleme |
| `@expo-google-fonts/caveat` | 0.4.2 | Caveat 400/600/700 |
| `@expo-google-fonts/kalam` | 0.4.1 | Kalam 300/400/700 |
| `@expo-google-fonts/patrick-hand` | 0.4.1 | Patrick Hand 400 |
| `@expo-google-fonts/comic-neue` | 0.4.1 | Comic Neue 400/400i/700 |
| `expo-haptics` | 58.0.8 | Dokunma geri bildirimi (varsa) |

### Görsel varlıklar (ek tur)

- `scripts/make-art.mjs` ile 11 illüstrasyon, 6 karalama ve 1 kâğıt dokusu SVG
  olarak üretildi (`npm run art`).
- `src/components/hand-drawn/Illustration.tsx` eklendi (`SvgXml`, memoize).
- Kullanım: karşılama 5 slaytı, `EmptyState` (7 ekran), profil avatarı, giriş,
  izinler, hedef düzenleyici, ana sayfadaki gardiyan notu.
- Ana sayfaya gerçek ekran süresi verisinden türetilen "Gardiyan notu" kartı
  eklendi (hedef kaldı/aşıldı); uydurma metin yok.

## 5. Çalıştırılan testler

| Komut | Sonuç |
| --- | --- |
| `npx tsc --noEmit` (strict + noUncheckedIndexedAccess) | 0 hata |
| `npx tsx --test tests/analytics.test.ts` | 9/9 geçti |
| `CI=1 npx expo export --platform web` | Başarılı, 13 rota paketlendi |
| Tarayıcı denetimi, 390×844, 13 rota | Yatay taşma 0 px; 40 pt altı dokunma hedefi 0 |
| Piksel örneklemesi (`/home`) | Kâğıt `#FAF4E9` %18,8; pastel mint/lavender/butter/blush toplam %8,1; koyu mürekkep %3,8 |
| Font uygulaması denetimi | Caveat_700Bold, Kalam_700Bold, PatrickHand_400Regular, ComicNeue_* yüklenmiş ve uygulanmış |
| Metin kırpılması denetimi | 0 kırpılmış metin düğümü |
| Depolama engelli senaryo (`localStorage` SecurityError) | Arayüz çizildi, konsol hatası yok |
| `npm run export:web` | Varlık yolları göreli (45 yol), mutlak `/assets` ve `/_expo` yolu kalmadı |

## 6. Bilinen hatalar ve sınırlar

- **Görsel denetim otomatik.** Ekran görüntüleri alındı ve ölçümlerle
  doğrulandı (taşma, kırpma, dokunma hedefi, renk dağılımı), ancak cihazda
  insan gözüyle son kontrol yapılmadı. Bu ortamda Android emülatörü yok.
- **Skia greni yalnızca native'de.** Web'de `GrainOverlay` boş döner; bu bilinçli
  bir sınır, hata değil. Native tarafta cihazda doğrulanmadı.
- **iOS kullanım verisi.** Apple kısıtı nedeniyle uygulamaya aktarılamıyor; ekran
  bunu söylüyor, veri uydurmuyor.
- **Koyu tema** tanımlı ama ekran ekran gözden geçirilmedi; bazı pastel tonlar
  koyu zeminde soluk kalabilir.
- `react-native-svg`'nin web çıktısında `clipPath` kimlikleri bileşen başına
  üretiliyor; aynı ekranda 55 SVG sorunsuz çizildi, ancak çok uzun listelerde
  kimlik çakışması olasılığı ileride izlenmeli.
- **Önizleme kutusu (CSP `sandbox`)** yüzünden barındırılan önizlemede font
  dosyaları yüklenemiyor ve sayfa opak origin'de çalışıyor. İki savunma
  eklendi: (1) `_layout.tsx` artık fontları beklemeden çiziyor, yani boş ekran
  yerine yedek fontlarla arayüz görünüyor; (2) depolama erişimi engellendiğinde
  `safeStorage` bellek içine düşüyor, uygulama açılmaya devam ediyor (bu senaryo
  `localStorage` engellenerek test edildi, arayüz çizildi). Fontların kendisi
  bu kutuda yüklenemediği için tipografi tam kimliğinde görünmez; cihazda ve
  normal tarayıcıda sorun yok.
- **Yol önekli barındırma düzeltildi.** Önizleme bir alt dizin altında servis
  edilirken tembel yüklenen rota parçaları taban adresi canlı `location.pathname`
  üzerinden okuyordu; yönlendirme sonrası (`/welcome`) mutlak kök yol üretip 404
  veriyor ve sayfa boş kalıyordu. `scripts/postexport.mjs` artık ilk yüklemedeki
  dizini `__DG_BASE__` olarak sabitliyor ve rota parçaları bunu kullanıyor. Kök
  alan adında davranış değişmez. Yol öneki altında `/welcome` ve `/home` açılıyor,
  kayıt akışı canlı API'ye ulaşıyor.

## 7. Henüz tamamlanmayan özellikler

| Alan | Durum |
| --- | --- |
| Supabase projesi | Şema hazır, proje provision edilmedi; env yoksa uygulama açıkça söylüyor |
| Google / Apple ile giriş | Yok, yalnızca e-posta + şifre |
| RevenueCat (premium) | Yok; premium kararı sunucu fonksiyonuna bağlı, istemci boolean'ı yok |
| OneSignal (bildirim) | Yok, profil ekranı "bekliyor" diyor |
| PostHog / Sentry | Yok |
| PDF rapor dışa aktarma | Yok, rapor ekranı bunu yazıyor |
| Gerçek engelleme | Kotlin/Swift kodu var, derlenmedi ve cihazda test edilmedi |
| Yarışmalar | Puan tablosu boş, katılım Faz 6'da |
| Entegrasyon / E2E testleri | Yok, yalnızca 9 birim testi |
| Native derlemeler | Bu ortamda Android SDK ve Xcode yok |

## 8. Bir sonraki aşamanın görevleri

1. Android Development Build al, `usage-stats` modülünü gerçek cihazda doğrula
   (izin akışı, oturum çıkarımı, engelleme overlay'i).
2. iOS'ta `FamilyControls` entitlement'ı ile shield akışını cihazda dene; veri
   aktarılamadığında ekranın dürüst mesaj verdiğini doğrula.
3. Koyu temayı ekran ekran gözden geçir, pastel tonları koyu zemin için ayarla.
4. Cihazda 60 fps ölçümü: uzun kullanım listesi ve grafik ekranlarında.
5. Supabase projesini provision et, RLS politikalarını gerçek istemciyle test et,
   `complete_focus_session` ve `award_xp` akışını uçtan uca çalıştır.
6. Faz 2: analitik ekranlarını gerçek veriyle tamamla, PDF dışa aktarmayı ekle.
7. Erişilebilirlik: TalkBack/VoiceOver ile tüm ekranları gez, odak sırasını doğrula.
