# Dijital Gardiyan

**Telefonunu sen yönet.**

Ekran süresini ölçen, uygulama kilitleyen, odak oturumları düzenleyen ve arkadaşlarla yarıştıran bir dijital denge uygulaması. Arayüz, ekteki el çizimi mockup'a sadık kalınarak "kâğıt üzerine çizilmiş" bir görsel dille (Hand-Drawn UI) kuruldu.

Bu depo **Faz 1 (Temel Altyapı)** durumundadır. Neyin gerçekten çalıştığı ve neyin henüz bağlanmadığı aşağıda açıkça listelenmiştir; çalışmayan hiçbir şey tamamlanmış gibi gösterilmez.

## APK derleme (GitHub Actions)

EAS hesabı ya da yerel Android SDK gerekmez. `.github/workflows/android-apk.yml`
önce tip denetimi ve testleri çalıştırır, sonra Android projesini `expo prebuild`
ile üretip `assembleRelease` ile APK'yı derler.

- Elle: GitHub → Actions → **Android APK** → *Run workflow*
- Etiketle: `git tag v0.1.0 && git push origin v0.1.0` (APK ayrıca Release'e eklenir)
- Çıktı: çalıştırma sayfasındaki **dijital-gardiyan-apk** artefaktı (30 gün saklanır)
- `versionCode` her derlemede çalıştırma numarasıyla artar, `versionName` `app.json`'dan gelir

Gizli değer olarak `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`,
`ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` eklenirse APK kendi keystore'unla
imzalanır; eklenmezse hata ayıklama anahtarıyla imzalanır ve yine kurulabilir
(`scripts/android-signing.mjs`). Play Store'a yüklemeden önce gerçek keystore şart.

## Hızlı başlangıç

```bash
npm install
cp .env.example .env        # EXPO_PUBLIC_API_URL (Cloudflare) veya Supabase anahtarları
npm run typecheck           # tsc --noEmit
npm test                    # analitik birim testleri
npm run web                 # tarayıcıda önizleme (Expo Go değil, web)
npm run export:web          # statik web çıktısı + göreli varlık yolları
npx expo prebuild           # native projeleri üret (android/ ios/)
npx expo run:android        # Development Build
npx expo run:ios            # Development Build

npm run api:migrate         # Cloudflare D1 şeması (yerel)
npm run api:dev             # Worker API: http://127.0.0.1:8787
npm run api:deploy          # Worker'ı Cloudflare'e yayınla (token gerekir)
```

Expo Go **kullanılmaz**: kullanım istatistikleri ve engelleme için native modül gerekir.

## Bu depoda gerçekten çalışan kısımlar

- El çizimi tasarım sistemi (`paper` açık / `ink` koyu): `src/design-system` içinde token'lar, tipografi, deterministik kalem yolları (mulberry32 tohumlu), motion kancaları ve tema sağlayıcı. Fontlar: Caveat (başlık), Kalam (alt başlık/sayı), Patrick Hand (gövde), Comic Neue (etiket) — hepsi `@expo-google-fonts` üzerinden yüklenir.
- 14 zorunlu el çizimi bileşeni + 2 yardımcı (`SketchFrame`, `SketchRing`, `SketchSkeleton`): `src/components/hand-drawn`. Kart/buton/giriş/onay kutusu/anahtar/ilerleme/gezinme/sekme/ikon/modal/bottom sheet/arka plan/rozet/grafik. Hepsi memoized, UI thread'de çalışan Reanimated animasyonlarıyla, Skia yalnızca gren ve gölge için kullanılır (her şey Skia değil).
- 5 sekmeli gezinme (Ana Sayfa, Kullanım, Odaklan, Yarışmalar, Profil) + onboarding (5 slayt, hedef seçimi), izin açıklama ekranı, limitler, raporlar, hedef düzenleme.
- TR/EN i18n; tüm metinler `src/i18n/locales/*.json` içinde, kodda gömülü string yok.
- Analitik çekirdeği saf TypeScript: oturum birleştirme, günlük/hedef yüzdeleri, saatlik dağılım, haftalık karşılaştırma. `tests/` altında 122 test geçiyor (analitik, tarih, CSV, seviye, bulut satırları, profil eşleme, uygulama simgeleri, limit modeli, katalog eşleştirme, hız sınırlama, çevrimdışı kuyruk, haftalık özet, hatırlatma/PDF, duyarlı yerleşim, çeviri anahtar eşliği, görev kuralları).
- Odak oturumu mağazası: duvar saati matematiği, uygulama öldürülüp açıldığında `restore()` ile kalan sürenin kurtarılması.
- Açılış ekranı: cihaz oranına göre ölçeklenen tam ekran kompozisyon (`assets/splash-full.png`, `scripts/make-splash.mjs`), native splash kapanınca aynı boyutta devam eden animasyon.
- Kilit teşhisi: erişilebilirlik servisinin "ayarlarda açık" mı yoksa "gerçekten çalışıyor" mu olduğu ayrı raporlanır; servis ölmüşse sayaç ön plan servisinden yürür ve arayüz kullanıcıyı doğrudan ilgili ayara yönlendirir.
- Bildirimler: haftanın yedi günü farklı yerel hatırlatma, kişiye göre (üye/misafir) metinler, sık geri çağırma takvimi (1–7, 10, 14, 21, 30. gün + çift hatırlatma), bildirime dokununca ilgili ekrana güvenli yönlendirme, uygulama kapalıyken gelen push'un açılışta yönlendirilmesi ve sunucudan günlük geri çağırma push'u (`src/features/notifications/`, `workers/api/src/lib/push.ts`).
- Supabase şeması: 15 tablo, RLS politikaları, XP/oturum/görev hesaplayan SECURITY DEFINER fonksiyonlar (`supabase/migrations`).
- Native modül iskeleti (`modules/usage-stats`): Android `UsageStatsManager` + `UsageEvents` ile oturum çıkarımı, `LauncherApps` ile politikaya uygun uygulama listesi, AccessibilityService ile engelleme; iOS `FamilyControls` / `ManagedSettings` / `DeviceActivity` uzantıları.

## Henüz bağlanmayan kısımlar (dürüst liste)

| Alan | Durum |
| --- | --- |
| Cloudflare API | **Yayında**: `https://dijital-gardiyan-api.dijital-gardiyan.workers.dev` — Worker + D1 gerçek hesapta çalışıyor; 37 uç nokta (ayarlar, uygulama kullanımı, limitler, odak oturumları, başarımlar, yarışmalar, arkadaş listesi, veri dışa aktarma, uygulama kataloğu, haftalık özet ve görevler dâhil), D1 destekli hız sınırlama ve pazartesi çalışan haftalık özet cron görevi; 98 adımlı canlı duman testi geçti (`python3 scripts/live-smoke.py`). Kurulum ve bilinen sınırlar: [docs/CLOUDFLARE-API.md](./docs/CLOUDFLARE-API.md). |
| Supabase projesi | İstemci kodu tamam (oturum, XP, yetki, bulut yedeği, arkadaş arama, sıralama). **Anahtarlar bu ortamda yok**; env yoksa uygulama "bağlı değil" der, sahte giriş yapmaz. Kurulum: [docs/SUPABASE-KURULUM.md](./docs/SUPABASE-KURULUM.md). |
| Google / Apple ile giriş | Yalnızca e-posta + şifre var. |
| Android / iOS derlemeleri | Bu Linux ortamında Android SDK ve macOS yok; native kod derlenmedi, cihazda doğrulanmadı. |
| Gerçek engelleme yürütmesi | Kotlin/Swift kodu yazıldı ama derlenip test edilmedi. Odak ekranı engelleme aktif değilken oturumu "başarılı" saymaz. Android'de kurulu uygulama simgesi artık `PackageManager` ile cihazdan okunuyor (kod hazır, derleme bu ortamda yapılamadı); iOS üçüncü taraf simgesi vermiyor. |
| OneSignal | **Bağlı**: `react-native-onesignal` + `onesignal-expo-plugin`, `external_id` eşleme, ön plan gösterimi, dokunma yönlendirmesi; sunucu push'u Worker'daki `ONESIGNAL_APP_ID` ve `ONESIGNAL_REST_API_KEY` gizli değişkenleriyle çalışır. Cihazda yeni build ile doğrulanmalı. |
| RevenueCat / PostHog / Sentry | Planlandı, entegre edilmedi; paketler kurulu değil. |
| Uygulama logoları | Cihaz simge vermezse Apple kataloğundan gerçek ad + logo (yalnızca uygulama adı gönderilir). iOS üçüncü taraf simgelerini vermiyor; Android'de yerel `PackageManager` okuması henüz yok. |
| PDF rapor dışa aktarma | Var: HTML cihazda kurulup `expo-print` ile PDF'e çevriliyor; cihazda denenmedi. |
| Entegrasyon / E2E testleri | Cihazda E2E yok; 106 birim testi ve 98 adımlı canlı API duman testi var. |
| Premium satın alma | Yetki okuma hazır; satın alma (StoreKit 2 / Play Billing) yok ve ekranda açıkça yazıyor. |
| Parola sıfırlama | Var: Worker uçları + OneSignal Email + `/(auth)/forgot-password`; canlı gelen kutusu testi bekleniyor. |
| Hesabı silme / veri indirme | Profil ekranında çalışıyor: onay modalı → `DELETE /v1/me`, JSON dışa aktarma → `/v1/me/export`. |

## Veri katmanı: Cloudflare Workers + D1

Kimlik doğrulama, günlük kullanım, XP, sıralama, arkadaşlıklar ve premium yetkisi
`workers/api/` altındaki Worker'da çalışır (harici paket yok, Web Crypto + D1).
XP ve sıralama puanı sunucuda hesaplanır; istemci miktar göndermez. İstemci
`EXPO_PUBLIC_API_URL` tanımlıysa Worker'ı, değilse Supabase'i kullanır.

```bash
npm run api:dev     # yerel Worker (D1 yerel)
npm run api:deploy  # Cloudflare'e dağıtım
```

## Klasör yapısı

```
app/                 Expo Router rotaları (tabs, onboarding, auth, modal ekranlar)
src/design-system/   token'lar, tipografi, kalem yolları, motion, tema, useMeasured
src/components/hand-drawn/  14 el çizimi bileşeni (+ SketchFrame, SketchRing, SketchSkeleton)
src/components/layout/      Screen, SectionTitle, StatTile, liste satırları
src/assets/          illustrations/, doodles/, textures/ (SVG, kodla üretilir), fonts/
src/features    usage/ (native köprü + analitik + demo), focus/, limits/
src/store       kalıcı ayarlar (zustand + AsyncStorage)
src/i18n        TR/EN sözlükler
modules/        usage-stats Expo modülü (Kotlin + Swift)
workers/api/    Cloudflare Worker API (src/, migrations/, wrangler.toml)
supabase/       SQL migrasyonları (şema, RLS, fonksiyonlar)
tests/          birim testleri
docs/           mimari ve faz raporu
scripts/        make-art.mjs (SVG görsel üreteci), postexport.mjs (web build yolları)
```

## Görseller (illüstrasyon ve karalamalar)

Tüm görseller raster değil SVG'dir ve `scripts/make-art.mjs` ile kod üzerinden
üretilir; elle çizilmiş hissi `src/design-system/pencil.ts` ile aynı titrek çizgi
mantığından gelir. Sabit tohumlar sayesinde üretim deterministiktir.

```bash
npm run art        # 11 illüstrasyon + 6 karalama + kâğıt dokusu yeniden üretilir
```

- `src/assets/illustrations/`: `onboarding-shield|time|goal|trophy|lock`,
  `mascot-guardian`, `auth-door`, `state-shield|chart|focus|trophy`
- `src/assets/doodles/`: `star`, `arrow`, `sun`, `cloud`, `sparkle`, `squiggle`
- `src/assets/textures/`: `paper-grain`
- `src/assets/illustrations/art.ts`: otomatik kayıt; ekranlar `Illustration`
  bileşeniyle (`name="state-chart" size={148}`) kullanır.

## Özellik durumu

Tüm özelliklerin ✓ / ◐ / ✗ listesi: [ROADMAP.md](./ROADMAP.md).
Satır satır durum panosu: [issue #14](https://github.com/safak-senal-61/dijital-gardiyan/issues/14).
Cloudflare API kurulumu: [docs/CLOUDFLARE-API.md](./docs/CLOUDFLARE-API.md).
Supabase kurulumu: [docs/SUPABASE-KURULUM.md](./docs/SUPABASE-KURULUM.md).

## Demo modu

Gerçek kullanım verisi yoksa (web, izin verilmemiş cihaz) uygulama **örnek veri** gösterebilir; bu durumda ekranda her zaman "Demo verisi" etiketi çıkar ve kaynak `src/features/usage/demo.ts` olarak işaretlenir. Etiket olmadan hiçbir sayı gösterilmez.
