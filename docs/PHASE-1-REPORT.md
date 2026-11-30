# Faz 1 Raporu — Temel Altyapı

Tarih: 30 Kasım 2026 · Expo SDK 58.1.0 · React Native 0.88.1 · React 19.3.0 · TypeScript 6.0.3 (strict)

Bu rapor, master prompt'un 21. bölümündeki zorunlu başlıkları izler. Kural gereği burada **çalışmayan hiçbir şey tamamlanmış sayılmadı**.

## 1. Tamamlanan özellikler

- Proje iskeleti: Expo SDK 58, expo-router, TypeScript strict + `noUncheckedIndexedAccess`, `@/*` ve `@modules/*` yol takma adları.
- Tema sistemi: iki palet (`paper` el çizimi açık, `ink` koyu), Caveat / Patrick Hand / Nunito fontları, boşluk–yarıçap–tipografi ölçeği, `light`/`dark`/`system` geçişi.
- El çizimi bileşen kütüphanesi: `SketchCard`, `SketchButton`, `SketchField`, `Doodle` (20 ikon), `ProgressRing`, `WeeklyBars`, wobble motoru, kâğıt dokulu arka plan.
- 5 onboarding slaytı (kaydırmalı, atlanabilir), günlük hedef seçimi, izin ekranı (izin istemeden önce ne için istendiğini anlatan 3 madde).
- E-posta/şifre kayıt ve giriş (zod doğrulaması, Supabase `signUp`/`signInWithPassword`, "hesap oluşturmadan devam et").
- Beş sekme: Ana Sayfa (hedef halkası, haftalık çubuklar, hızlı eylemler), Kullanım (saatlik dağılım, kategori çubukları, uygulama listesi), Odaklan (mod seçimi, geri sayım, mola), Yarışmalar (sıralama, davet), Profil (XP, rozetler, ayarlar).
- Ekranlar: limitler, raporlar, hedef düzenleme.
- TR/EN i18n, cihaz diline göre otomatik seçim, hiç gömülü metin yok, `document.documentElement.lang` senkronu (Türkçe büyük harf sorunu için).
- Kalıcı mağazalar: ayarlar, odak oturumu (duvar saati matematiği + `restore()`), uygulama limitleri.
- Analitik çekirdeği: 11 saf fonksiyon + 9 birim testi.
- Kullanım köprüsü: native modül var/yok tespiti, `loading / ready / empty / permission-required / unavailable` durum makinesi, demo verisinin **her zaman etiketlenmesi**.
- Supabase: 15 tablo, RLS politikaları, 7 doğrulama fonksiyonu, görev ve rozet seed verisi (636 satır SQL).
- Native modül iskeleti: Android `UsageStatsManager` + `LauncherApps` + AccessibilityService, iOS FamilyControls/ManagedSettings + 3 uzantı (569 satır Kotlin/Swift).
- Arayüz doğrulaması: 12 rota 390×844 boyutunda tarayıcıda gezildi; yatay taşma 0, kırpılan metin 0, 36 pikselden küçük dokunma hedefi 0.

## 2. Oluşturulan dosyalar

Toplam 63 dosya (node_modules ve build çıktıları hariç).

- Kök: `app.json`, `package.json`, `tsconfig.json`, `babel.config.js`, `.env.example`, `.gitignore`, `README.md`
- `app/`: `_layout.tsx`, `index.tsx`, `permissions.tsx`, `limits.tsx`, `reports.tsx`, `goal-editor.tsx`, `(onboarding)/{_layout,welcome,goal}.tsx`, `(auth)/{_layout,sign-in,sign-up}.tsx`, `(tabs)/{_layout,home,usage,focus,challenges,profile}.tsx`
- `src/theme/`: `tokens.ts`, `index.tsx`
- `src/components/sketch/`: `wobble.ts`, `SketchCard.tsx`, `SketchButton.tsx`, `SketchField.tsx`, `Doodle.tsx`, `ProgressRing.tsx`, `WeeklyBars.tsx`
- `src/components/ui/`: `Paper.tsx`, `Bits.tsx` · `src/components/charts/`: `HoursChart.tsx`, `CategoryBars.tsx`
- `src/features/usage/`: `types.ts`, `platform.ts`, `usageModule.ts`, `demo.ts`, `analytics.ts`, `useUsage.ts` · `src/features/focus/useFocusStore.ts` · `src/features/limits/useLimitsStore.ts`
- `src/store/useSettingsStore.ts`, `src/lib/{format,env,supabase}.ts`, `src/i18n/index.ts` + `locales/{tr,en}.json`
- `modules/usage-stats/`: `expo-module.config.json`, `index.ts`, `android/build.gradle`, `AndroidManifest.xml`, `UsageStatsModule.kt`, `GuardianAccessibilityService.kt`, `LimitEvaluator.kt`, `res/values/strings.xml`, `res/xml/guardian_accessibility_service.xml`, `ios/UsageStatsModule.swift`, `ios/extensions/{DeviceActivityMonitor,ShieldConfiguration,ShieldAction}Extension.swift`
- `supabase/migrations/`: `0001_schema.sql`, `0002_rls.sql`, `0003_functions.sql`
- `tests/analytics.test.ts`, `docs/ARCHITECTURE.md`, `docs/PHASE-1-REPORT.md`

## 3. Değiştirilen dosyalar

Depo bu oturumda sıfırdan kuruldu, önceden var olan kod yoktu. Oturum içinde düzeltilenler:

- `src/components/sketch/SketchCard.tsx` — basılabilir kartlarda düzen özellikleri dış `Pressable`'a taşındı. Önce kartlar içsel genişliğe çöküyordu (hızlı eylem kartları 69 px, "Raporlar" yazısı kırpılıyordu); şimdi 172×98.
- `app/(onboarding)/welcome.tsx` — "Atla" bağlantısı 25×23 pikselden 64×44 dokunma hedefine çıkarıldı.
- `package.json` — `test` ve `export:web` betikleri eklendi.

## 4. Kullanılan paketler

`expo@58`, `expo-router`, `expo-dev-client`, `expo-font`, `expo-splash-screen`, `expo-secure-store`, `expo-localization`, `expo-haptics`, `expo-linear-gradient`, `expo-linking`, `expo-constants`, `expo-status-bar`, `react-native@0.88`, `react@19.3`, `react-native-svg`, `react-native-reanimated`, `react-native-gesture-handler`, `react-native-safe-area-context`, `react-native-screens`, `@react-native-async-storage/async-storage`, `zustand`, `@tanstack/react-query`, `@supabase/supabase-js`, `i18next` + `react-i18next`, `react-hook-form`, `zod`, `@expo-google-fonts/{caveat,patrick-hand,nunito}`, `react-native-web`.

Kurulu **değil** (henüz entegre edilmedi): `react-native-purchases` (RevenueCat), `oneshot`/`react-native-onesignal`, `posthog-react-native`, `@sentry/react-native`, `expo-print`/`expo-sharing` (PDF).

## 5. Çalıştırılan testler

| Komut | Sonuç |
| --- | --- |
| `npx tsc --noEmit` | 0 hata |
| `npx tsx --test tests/analytics.test.ts` | 9 geçti, 0 başarısız (oturum birleştirme, hedef yüzdesi, haftalık ortalama, seri hesabı, saatlik kovalar, limit eşiği, kategori toplamı, delta, hafta noktaları) |
| `CI=1 npx expo export --platform web` | Başarılı bundle |
| Tarayıcı düzeni denetimi (12 rota, 390×844) | Yatay taşma 0, kırpma 0, küçük hedef 0 |

Test edilmeyenler: native kod (derlenmedi), Supabase SQL'i canlı veritabanında çalıştırılmadı, entegrasyon ve E2E testi yok.

## 6. Bilinen hatalar

- iOS'ta `FamilyControls` entitlement'ı Apple onayı gerektirir; onay olmadan modül derlenir ama izin veremez. Kod içinde bu durum hata olarak döndürülüyor, ekran "kullanılamıyor" gösteriyor.
- `expo export` ile statik (SSG) çıktı alınamıyor: `@expo/router-server` render modülü bu kurulumda çözümlenmiyor. Bu yüzden web önizlemesi tek sayfa (SPA) olarak servis ediliyor; derin bağlantıda yenileme 404 verir.
- Demo modunda haftalık seri, gerçek veri gelmediği için yapay veriden hesaplanır; ekranda etiketlenir.
- Odak oturumu uygulama tamamen kapatılıp cihaz yeniden başlatıldığında native tarafta yeniden kurulum henüz yok; JS tarafı `restore()` ile kalan süreyi kurtarıyor ancak engelleme shield'ı yeniden kurulmuyor.

## 7. Henüz tamamlanmayan özellikler

Google/Apple ile giriş, RevenueCat abonelik akışı (FREE/PRO/FAMILY), OneSignal bildirimleri, PostHog analitiği, Sentry, PDF rapor dışa aktarma, gerçek engelleme yürütmesinin cihazda doğrulanması, Android 11+ paket görünürlüğü için `<queries>` ince ayarı, arkadaşlık isteği akışının uçtan uca bağlanması, yarışma puanlamasının istemciye yansıması, hesap silme/veri dışa aktarma ekranı, erişilebilirlik etiketlerinin tam denetimi, entegrasyon ve E2E testleri.

## 8. Bir sonraki aşamanın görevleri (Faz 2 — Android çekirdek)

1. `expo prebuild` ile `android/` üret, `usage-stats` modülünü Gradle'a bağla, cihazda derle.
2. `PACKAGE_USAGE_STATS` izin akışını gerçek cihazda test et: reddetme, sonradan verme, `AppOps` kontrolü.
3. Oturum birleştirmeyi 7 günlük gerçek veriyle doğrula; saat dilimi ve gece yarısı sınırlarını Yeni Yıl / DST senaryolarıyla sına.
4. AccessibilityService engellemesini uçtan uca çalıştır: limit aşımı → overlay → "kapat" akışı.
5. `daily_usage` / `app_usage` tablolarına senkronizasyonu kur (yerel kuyruk + çevrimdışı dayanıklılık).
6. Supabase projesini provision et, migrasyonları uygula, RLS politikalarını iki hesapla doğrula.
7. Faz 2 raporunu aynı 8 başlıkla yaz.
