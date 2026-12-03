# Mimari

## Katmanlar

```
UI (app/, src/components)      →  saf görsel, veri hesaplamaz
Tasarım sistemi (src/design-system) →  token, tipografi, kalem yolları, motion, tema
Durum (src/features, src/store) →  saf TS mağazalar + React hook'ları
Köprü (modules/usage-stats)     →  Expo Module, Kotlin / Swift
Bulut (supabase/)               →  tablolar, RLS, doğrulama fonksiyonları
```

Kural: UI hiçbir zaman ham native veriye dokunmaz. Her ekran `useUsage()`, `useFocusStore()` veya `useLimitsStore()` üzerinden okur. Bu sayede web önizlemesinde de aynı arayüz çalışır, sadece veri kaynağı "kullanılamıyor" durumuna düşer.

## Kullanım verisi akışı

1. `modules/usage-stats` Android'de `UsageStatsManager.queryEvents` ile ham olayları (ACTIVITY_RESUMED / PAUSED) okur.
2. Oturumlar birleştirilir: aynı paket için ardışık olaylar tek oturuma indirgenir, 2 saniyeden kısa boşluklar yutulur, yarım kalan oturum gün sonunda kapatılır.
3. Gün sınırları **cihazın yerel saat diliminde** hesaplanır; sunucuya gönderilirken UTC'ye çevrilir ve `timezone` alanı ayrıca saklanır (gece yarısı kayması olmasın diye).
4. Sonuç `DayUsage { date, totalSeconds, hourly[24], apps[] }` olarak JS'e döner.
5. `analytics.ts` içindeki saf fonksiyonlar (toplam, kategori, haftalık ortalama, seri, hedef yüzdesi) bu nesneyi işler — hepsi birim testli.

Uygulama listesi `LauncherApps.getActivityList()` ile alınır; **QUERY_ALL_PACKAGES kullanılmaz** (Google Play politikası). Bu yüzden yalnızca başlatıcıda görünen uygulamalar listelenir, bu da Play uyumluluğu için bilinçli bir sınırdır.

## Engelleme

- **Android:** `AccessibilityService` ön plandaki paketi `TYPE_WINDOW_STATE_CHANGED` olayından okur, `LimitEvaluator` ile kuralı değerlendirir ve tam ekran engel overlay'i gösterir. Servis **ekran metnini okumaz**, düğüm ağacından tek bir metin bile almaz; yalnızca paket adı, olay türü, kaydırma deltası ve görünüm sınıf adına bakar. `canRetrieveWindowContent=true` yalnızca Android'in `TYPE_VIEW_SCROLLED` / `TYPE_WINDOW_CONTENT_CHANGED` olaylarını bu servise teslim etmesi için gereklidir; sosyal medya sayımı bu olaylara dayanır.
- **iOS:** `FamilyControls` + `ManagedSettings` shield'ları; `DeviceActivityMonitor` uzantısı eşik aşımını yakalar, `ShieldConfiguration` görünümü, `ShieldAction` da "5 dakika daha" gibi sınırlı esneklikleri yönetir. iOS'ta kullanım verisi Apple kısıtı nedeniyle uygulamaya aktarılamaz; bu durumda **veri uydurulmaz**, ekran "iOS'ta kullanım verisi paylaşılamıyor" der.

Engelleme gerçekten aktif değilse odak oturumu `completed` olarak kaydedilmez; `abortedReason: 'blocking-inactive'` ile düşer.

## XP ve premium doğrulaması

İstemci XP miktarı göndermez. `complete_focus_session(session_id)` sunucuda oturum süresini ve engelleme aktifliğini doğrular, XP'yi kendisi hesaplar ve `xp_ledger`'a yazar. Premium kararı `has_entitlement()` fonksiyonu ile `subscriptions` tablosundan okunur; istemciden gelen boolean asla kullanılmaz. RLS tüm tablolarda açık, `service_role` anahtarı uygulamada yok (`src/lib/env.ts` sadece `EXPO_PUBLIC_*` okur).

## Tema ve el çizimi efekti

`src/design-system/pencil.ts` deterministik bir PRNG (mulberry32) ile her karta sabit bir "el çizimi" eğrisi üretir: aynı `seed` = aynı çizgi, gereksiz yeniden hesap yok. Kenarlık iki ince çizgi olarak çizilir, kart 0.6–1 derece döner, gölge sert offsetlidir. Ayrıntılı bileşen sözleşmeleri `docs/HAND-DRAWN-DESIGN.md` içinde.

Teknoloji dağılımı bilinçli: düzen ve metin normal React Native bileşenleriyle, organik kenarlar `react-native-svg` ile, kâğıt greni yalnızca native'de Skia `FractalNoise` ile. Her şey Skia ile çizilmez; düşük donanımlı Android'de de akıcı kalsın diye ağır efektler opsiyonel (`grid`, `speckle`, `hatch`).

## Neden web export var

Bu ortamda Android SDK / Xcode yok. Arayüzün gerçekten çalıştığını doğrulamak için `expo export --platform web` ile aynı React Native kodundan statik bir build alınır; tarayıcıda 390×844 boyutunda tüm rotalar gezilerek taşma, kırpma ve dokunma hedefi denetlenir. Web, ürün hedefi değil, doğrulama aracıdır.
