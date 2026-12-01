# Yol Haritası ve Özellik Durumu

Bu dosya projedeki **her özelliğin** gerçek durumunu tek listede gösterir.

**İşaretler**

| İşaret | Anlamı |
| --- | --- |
| ✓ | Tamamlandı ve kodda çalışıyor |
| ◐ | Kısmi: kod var, uçtan uca doğrulanmadı veya bir parçası eksik |
| ✗ | Henüz yok |

> Kural: Çalışmayan bir özellik arayüzde tamamlanmış gibi gösterilmez.
> Platform kısıtlamaları (özellikle iOS Screen Time) ürün metinlerinde açıkça yazılır.
> Arayüzde gösterilen hiçbir veri uydurulmaz; demo veriler `DemoTag` ile işaretlenir.

**Özet:** 94 ✓ · 21 ◐ · 9 ✗

---

## 1. Tasarım sistemi ve görseller — [#1](https://github.com/safak-senal-61/dijital-gardiyan/issues/1), [#2](https://github.com/safak-senal-61/dijital-gardiyan/issues/2), [#3](https://github.com/safak-senal-61/dijital-gardiyan/issues/3)

- ✓ Marka paleti ve tasarım token'ları (`src/design-system/tokens.ts`)
- ✓ El çizimi çizgi üreteci (`pencil.ts`, tohumlu/tutarlı titreme)
- ✓ Zorunlu 14 bileşen: SketchButton, SketchCard, SketchInput, SketchToggle, SketchSlider, SketchProgress, SketchBadge, SketchModal, SketchTabBar, SketchHeader, SketchList, SketchAvatar, SketchChart, SketchDivider
- ✓ Ek çizim bileşenleri: SketchFrame (kontura uyan gölge), SketchRing, SketchSkeleton, StatList, DemoTag
- ✓ React Native + SVG + Skia birlikte kullanımı (her şey Skia ile çizilmiyor)
- ✓ 11 SVG illüstrasyon + 6 karalama + 1 doku (`scripts/make-art.mjs`, `npm run art`)
- ✓ 3 yapay zekâ sahnesi (`AiArt`)
- ✓ Boş durumlar ve hata durumları için görsel kullanımı
- ✓ Karanlık kâğıt/mürekkep teması, tüm ekranlarda tutarlı
- ✓ Karanlık–aydınlık tema geçişi: kâğıt (`paper`) ve mürekkep (`ink`) paletleri, profil ekranındaki anahtar, seçim kalıcı (`DesignProvider mode`)
- ✓ Tablet/geniş ekran düzeni: `Screen` içeriği ortalar ve 760/980dp ile sınırlar, uygulama ızgarası genişliğe göre 3–6 sütun (`src/design-system/breakpoints.ts`, `tests/layout.test.ts`)

## 2. Tipografi ve yerelleştirme — [#3](https://github.com/safak-senal-61/dijital-gardiyan/issues/3), [#4](https://github.com/safak-senal-61/dijital-gardiyan/issues/4)

- ✓ Dört el yazısı fontu projede: Caveat, Kalam (başlık), Patrick Hand (metin), Comic Neue (vurgu)
- ✓ Web çıktısında fontlar data-URI olarak gömülü (CSP altında da yükleniyor)
- ✓ Türkçe + İngilizce sözlük (`src/i18n/locales/tr.json`, `en.json`)
- ✓ Tüm ekran metinleri sözlükten geliyor, cihaz diline göre seçim
- ✓ Dil değiştirme düğmesi (ayarlarda; seçim kalıcı, cihaz dili başlangıç değeri)
- ✓ Üçüncü dil ekleme altyapısı: anahtar eşliği ve kapsam denetimi (`src/i18n/keys.ts`, `tests/i18n.test.ts`). Üçüncü dil metni henüz yazılmadı; eksik anahtar testte yakalanıyor

## 3. Kimlik doğrulama ve bulut — [#5](https://github.com/safak-senal-61/dijital-gardiyan/issues/5)

- ✓ Supabase istemcisi ve ortam değişkeni okuma (`src/lib/env.ts`, `supabase.ts`)
- ✓ Giriş / kayıt ekranları gerçek `signInWithPassword` / `signUp` çağırıyor
- ✓ Oturum durumu (`useSession`: not_configured / loading / signed_out / signed_in)
- ✓ Anahtar yoksa dürüst "Supabase bağlı değil" hatası (sahte giriş yok)
- ◐ Canlı proje bağlantısı — **proje anahtarları bu ortamda yok**, kod hazır
- ◐ Parola sıfırlama akışı: Worker (`/v1/auth/password/forgot`, `/v1/auth/password/reset`), OneSignal Email ve `/(auth)/forgot-password` ekranı hazır (canlıda e-posta testi bekleniyor)
- ◐ E-posta doğrulama sonrası yönlendirme ekranı: Worker (`/v1/auth/email/send`, `/v1/auth/email/verify`), OneSignal Email ve `/(auth)/verify-email` ekranı hazır (canlıda e-posta testi bekleniyor)
- ✓ Çıkış yap ve hesabı sil arayüzü: profil ekranında onay modalı, `DELETE /v1/me` sonrası oturum temizleniyor
- ✓ Kendi verisini indirme: `/v1/me/export` yanıtı JSON olarak paylaşılıyor (profil → "Verilerimi indir")
- ✓ Hesap silme sunucu fonksiyonu (`delete_my_account`)
- ✓ Günlük kullanımı buluta yedekleme (`syncDailyUsage`, `user_id+usage_date` upsert, demo veri göndermez)
- ◐ Bulut yedeğinin canlı testi
- ✓ Uygulama bazlı kullanım ve odak oturumlarının buluta yazılması: `/v1/usage/apps` ve `/v1/focus/*` canlı; bulut yedeği hem günlük toplamı hem uygulama bazlı süreleri gönderiyor (simge dosyaları gönderilmiyor)
- ◐ Çevrimdışı kuyruk: başarısız gün/özet yüklemeleri geri çekilme (30 sn → 30 dk, 6 deneme) ile kuyruğa alınıyor, bağlantı gelince gönderiliyor (`src/features/cloud/queue.ts`, 9 test) — cihazda uçtan uca denenmedi

## 4. Ekran süresi ve kilitleme — [#6](https://github.com/safak-senal-61/dijital-gardiyan/issues/6), [#7](https://github.com/safak-senal-61/dijital-gardiyan/issues/7)

- ✓ Kullanım ölçüm arayüzü ve sağlayıcı katmanı (`src/features/usage/`)
- ✓ Android UsageStats + iOS DeviceActivity için Kotlin/Swift köprü iskeletleri (modüler, RN ortak iş mantığı)
- ◐ Gerçek cihaz ölçümü — bu ortamda native derleme alınamıyor, cihazda test edilmedi
- ✓ Veri alınamadığında sahte veri üretilmiyor; demo mod açıkça etiketli
- ✓ Günlük hedef, uygulama limitleri ve odak oturumu arayüzü
- ✓ Limitler sunucuya yazılıyor (`/v1/limits`): aç/kapat, sil ve açılışta birleştirme; sunucu yoksa "yalnızca bu cihazda" etiketi
- ✓ Kullanıcının kendi uygulamaları için otomatik görsel: gerçek simge varsa o, yoksa marka işareti, tanınmayanlar için ad baş harfleri + kalıcı pastel renk (`AppIcon`, `AppUsageGrid`)
- ◐ Ekran görselinde uygulama simgelerinin cihazdan okunması: Android'de `PackageManager`/`LauncherApps` ile yerel okuma kodu hazır (derlenmedi); iOS üçüncü taraf simgesi vermediği için orada katalog/baş harf kullanılıyor ve ürün metninde yazılı
- ◐ Uygulama kilitleme: Android `AccessibilityService` (`GuardianAccessibilityService`), `LimitEvaluator` ve `BlockOverlayActivity` kodu hazır (cihazda test edilmedi); iOS `ManagedSettings` henüz yok
- ◐ Engel aktif değilse oturum "korumalı" sayılmıyor: sayaçlar ayrı tutuluyor, odak ekranı `startFocusBlock` sonucunu aktarıyor (`protectedSessions` / `unprotectedSessions`). Native engellemenin gerçekten çalıştığını doğrulayan döngü cihazda test edilmedi
- ◐ Arka plan servisi ve yeniden başlatma sonrası devamlılık (Android): `GuardianMonitorService` (`ForegroundService`) ve `GuardianBootReceiver` (`BOOT_COMPLETED`) kodu hazır (cihazda test edilmedi)
- ✗ iOS Screen Time yetki akışı ve aile paylaşımı
- ◐ Zamanlanmış (programlı) kilitleme: Android `LimitEvaluator` içinde gün + saat aralığı (gece yarısını aşan pencereler dahil) kodu hazır (cihazda test edilmedi)
- ◐ Sallayınca açılan sosyal medya özet kartı (Android): `ShakeDetector` + `SocialStatsStore` + `TopPeekOverlay` eklendi; uygulama kapalıyken ve diğer uygulamaların üzerinde çalışır (cihazda test edilmedi)

## 5. Oyunlaştırma — [#8](https://github.com/safak-senal-61/dijital-gardiyan/issues/8)

- ✓ XP defteri (`xp_ledger`) üzerinden istemci okuması (`useXp`)
- ✓ Seviye hesabı (`levelFromXp`, 250 XP/seviye, 50 seviye tavanı) + testler
- ✓ Sunucu tarafı XP verme fonksiyonu (`award_xp`) — istemci XP değeri gönderemez
- ✓ Profilde sunucu XP'si ve cihaz ilerlemesi ayrı ayrı etiketli
- ✓ XP olayları: hedef tutma (`/v1/xp/claim`) ve tamamlanan odak oturumu (`/v1/focus/complete`) sunucuda doğrulanıp `xp_ledger`'a yazılıyor; istemci XP miktarı göndermiyor
- ✓ Görev XP'si: görevler sunucudaki tamamlanmış odak oturumları ve hedef günlerinden değerlendiriliyor (`workers/api/src/lib/tasks.ts`); sıralamanın %20'lik görev bileşeni artık gerçek veriden geliyor
- ✓ Başarım kataloğu ve açılma kuralları sunucuda (`/v1/achievements`, 6 başarım: ilk adım, 3/7 gün seri, odak ustası, 100 saat odak, dengeli ay)
- ✓ Kullanıcı başarımları (`user_achievements`, migration 0002)
- ✓ Başarım vitrini (`/achievements`): sunucudan gelen 6 başarım, ilerleme çubuğu ve açılma durumu
- ◐ Seri hesabı sunucuda var (`goalStreak`, başarım kuralı); ana ekranda gösterilmiyor
- ✓ Görev tamamlama akışı: `GET /v1/tasks` bu haftanın 5 görevini ilerleme ve tamamlanma durumuyla döndürüyor; başarımlar ekranında gösteriliyor, canlıda doğrulandı. Kural eşikleri birim testlerinde (`tests/tasks.test.ts`) sınanıyor

## 6. Sıralama ve sosyal — [#9](https://github.com/safak-senal-61/dijital-gardiyan/issues/9)

- ✓ `weekly_leaderboard(p_week_start)` — puan yalnızca ekran süresine bağlı değil: hedef %40, odak %30, görev %20, gelişim %10
- ✓ Gizlilik anahtarı (`privacy_settings->>'share_usage_with_friends'`) sıralamaya uygulanıyor
- ✓ İstemci tarafı: sunucu bağlı değilse dürüst uyarı, uydurma sıra yok
- ✓ Arkadaş arama (`search_profiles` RPC) ve istek gönderme (tekrar istekte 23505 yakalanıyor)
- ✓ Arkadaş ekleme modalı (canlı arama, durum mesajları)
- ✓ Gelen istekleri listeleme, kabul etme ve yok sayma (`GET /v1/friends/requests`, `POST /v1/friends/accept`, `DELETE /v1/friends`)
- ✓ Arkadaş listesi ve arkadaş silme (`GET /v1/friends`, `DELETE /v1/friends?username=`)
- ✓ Haftalık yarışma: oluşturma, katılma/ayrılma ve puan tablosu ekrandan `/v1/challenges` uçlarına bağlı
- ✓ Sıralamanın canlı veriyle testi: iki test hesabıyla sıralama, puan bileşenleri ve gizlilik anahtarı canlıda denendi (`scripts/live-smoke.py`)

## 7. Premium — [#10](https://github.com/safak-senal-61/dijital-gardiyan/issues/10)

- ✓ Yetki sunucudan okunuyor: `has_entitlement` RPC + `subscriptions.expires_at` (`useEntitlement`)
- ✓ Premium rozeti istemci boolean'ı ile değil, sunucu yanıtıyla çiziliyor
- ✓ Premium ekranı: yetkiler, fiyat yerine dürüst "satın alma henüz açık değil" bilgisi
- ✗ Satın alma (RevenueCat / StoreKit 2 / Play Billing)
- ✗ Satın almayı sunucuya işleyen webhook / makbuz doğrulama
- ✗ Aile planı daveti ve üye yönetimi
- ✗ Premium'a bağlı özellik kapıları (ör. sınırsız rapor) — plan var, kod yok

## 8. Raporlar ve veri — [#11](https://github.com/safak-senal-61/dijital-gardiyan/issues/11)

- ✓ Günlük/haftalık grafikler (`SketchChart`), özet istatistikler (`StatList`)
- ✓ CSV dışa aktarma (`src/features/reports/csv.ts`, `exportCsv.ts`) + 4 testi
- ✓ Veri yoksa boş durum görseli, sıfır uydurulmuyor
- ◐ İçgörü metinleri (kural tabanlı; gerçek veriyle cihazda doğrulanmadı)
- ◐ PDF rapor dışa aktarma: HTML cihazda kurulup `expo-print` ile PDF'e çevriliyor, paylaşım sayfası açılıyor (`src/features/reports/reportHtml.ts`, `pdf.ts`) — cihazda denenmedi
- ✓ Dönem seçici (gün/hafta/ay) rapor ekranında

## 9. Bildirim, analitik, hata izleme

- ◐ Anlık bildirimler: `react-native-onesignal` + `onesignal-expo-plugin` ve Worker gönderim yardımcısı (`workers/api/src/lib/onesignal.ts`) eklendi; EAS/cihaz derlemesinde uçtan uca push testi bekleniyor
- ✗ Analitik (PostHog)
- ✗ Hata izleme (Sentry)
- ◐ Hatırlatma bildirimleri: günlük yerel bildirim, varsayılan 21:00, profil ekranında anahtar; izin yoksa hiçbir şey zamanlanmaz ve arayüz bunu söyler (`src/features/notifications/*`) — cihazda denenmedi

## 10. Kalite ve altyapı — [#12](https://github.com/safak-senal-61/dijital-gardiyan/issues/12), [#13](https://github.com/safak-senal-61/dijital-gardiyan/issues/13)

- ✓ TypeScript strict + `noUncheckedIndexedAccess`
- ✓ 106 birim testi (`npm test`) — CSV, tarih, seviye, bulut satırları, profil eşleme, uygulama simgeleri, limit modeli, katalog eşleştirme, kimlik doğrulama yardımcıları, hız sınırlama, çevrimdışı kuyruk, haftalık özet, hatırlatma/PDF, duyarlı yerleşim, çeviri anahtarları, görev kuralları
- ✓ Her aşamada `tsc`, test ve `export:web` çalıştırılıyor
- ✓ GitHub issue'ları ve bu yol haritası ile şeffaf durum takibi
- ✓ Erişilebilirlik: 44 pt dokunma hedefleri, `accessibilityLabel`/`role`, kontrast
- ✓ Supabase şeması (14 tablo), RLS politikaları, sunucu fonksiyonları
- ✓ GitHub Actions CI (`.github/workflows/ci.yml`): `typecheck`, `npm test`, `wrangler deploy --dry-run`
- ✓ Bileşen/ekran testleri (`npm run test:components`, React Native Testing Library + Jest — `tests/components/SketchComponents.test.tsx`)
- ◐ Uçtan uca (E2E) testler: `npm run test:e2e` canlı API E2E testi çalışıyor; `.maestro/auth-and-focus.yaml` mobil akışı hazır (cihazda çalıştırılmadı)
- ✗ Mağaza derlemeleri (EAS Build) ve sürüm imzalama

## 11. Cloudflare API (Workers + D1) — [#15](https://github.com/safak-senal-61/dijital-gardiyan/issues/15)

- ✓ Worker kod tabanı, bağımlılıksız (`workers/api/`, Web Crypto + D1)
- ✓ D1 şeması: users, sessions, profiles, daily_usage, xp_ledger, friendships, subscriptions + 0002: user_settings, app_usage, app_limits, focus_sessions, challenges, challenge_participants, user_achievements
- ✓ Kendi kimlik doğrulaması: PBKDF2 parola türetme + HS256 JWT + iptal edilebilir oturum
- ✓ Günlük kullanım kaydı: gelecek tarih, 24 saatten uzun gün ve 120 günden eski kayıtlar reddedilir
- ✓ XP sunucuda: tekrar talep 0 döner, istemci XP miktarı göndermez
- ✓ Haftalık sıralama: hedef %40, odak %30, görev %20, gelişim %10 + gizlilik anahtarı
- ✓ Arkadaşlık: arama, istek, gelen istekler, kabul, çift istek yakalama
- ✓ Premium yetkisi sunucudan; satın alma kapalı bilgisi yanıtta
- ✓ Hesap silme tüm verileri temizler
- ✓ İstemci entegrasyonu: oturum, XP, yetki, bulut yedeği, sıralama, arkadaş arama API'ye dönebilir
- ✓ Yerel D1 üzerinde uçtan uca test (kayıt, XP, sıralama, arkadaşlık, çıkış, silme)
- ✓ Gerçek Cloudflare hesabına dağıtım: Worker + D1 canlı (`dijital-gardiyan-api.dijital-gardiyan.workers.dev`), migration 0002 uygulandı
- ✓ Odak oturumu sunucuda doğrulanıyor: süre, oturumun başlangıcından bu yana geçen gerçek zamandan uzun olamaz; XP dakika başına 1, oturum başına bir kez
- ✓ Ayarlar (`/v1/settings`), uygulama bazlı kullanım (`/v1/usage/apps`), limitler (`/v1/limits`), odak (`/v1/focus/*`), başarımlar (`/v1/achievements`), yarışmalar (`/v1/challenges`)
- ✓ Sıralamada odak bileşeni artık gerçek: tamamlanmış oturumlardan hesaplanıyor (görev bileşeni 0, yanıtta yazıyor)
- ✓ 106 birim testi (katalog eşleştirme ve simge kuralları dahil)
- ✓ 98 adımlı canlı duman testi (`scripts/live-smoke.py`) — yayındaki API üzerinde geçti (arkadaş listesi/silme, veri dışa aktarma, katalog araması, haftalık özet, görevler ve hız sınırlama dahil)
- ✓ Arkadaş listesi ve silme uçları (`GET /v1/friends`, `DELETE /v1/friends`), veri dışa aktarma (`GET /v1/me/export`)
- ✓ Uygulama kataloğu (`GET /v1/apps/lookup`): Apple iTunes Search API'sinden gerçek ad ve logo, D1'de 7 günlük önbellek (`app_catalog_cache`)
- ◐ E-posta doğrulama ve parola sıfırlama: OneSignal Email + Worker uçları (`/v1/auth/password/*`, `/v1/auth/email/*`) ve uygulama ekranları canlıda (gerçek gelen kutusu testi bekleniyor)
- ✓ Hız sınırlama (rate limiting): D1 sayaçları, uç bazlı kurallar, 429 + `retry-after` (`workers/api/src/lib/rateLimit.ts`, migration 0004) — canlıda doğrulandı
- ✓ Görev (task) doğrulaması: görevler istemci beyanıyla değil sunucudaki odak oturumları ve hedef günleriyle ölçülüyor; `challenge_participants.completed_tasks` sütunu kaldırıldı (migration 0006) çünkü beyana açıktı
- ◐ İstemci ekranlarının yeni uçlara bağlanması: odak, limitler, başarımlar, yarışmalar, ayarlar, arkadaşlar ve veri dışa aktarma bağlı; uygulama bazlı kullanım listesi yalnızca cihazdan okunuyor
- ✓ Cron ile haftalık özet / otomatik XP: pazartesi 06:00 UTC (`[triggers] crons`), `runWeeklyJob` özet yazıyor ve 5 gün hedefi tutan kullanıcıya 60 XP veriyor; `GET /v1/summary/weekly` canlı doğrulandı — ilk zamanlanmış çalışma henüz gözlenmedi
- ✓ R2 üzerinde rapor dosyaları: `digitalguardbucket` R2 bucket'ı Worker'a bağlı (`POST/GET /v1/reports`), canlı E2E testiyle doğrulandı

## 12. Uygulama kimliği ve logolar

- ✓ Cihaz simge vermezse gerçek ad + logo çözümlemesi (`src/features/apps/catalog.ts`): Apple iTunes Search API'ye yalnızca uygulama adı gönderilir, paket kimliği varsa birebir eşleşme önceliklidir
- ✓ Zayıf eşleşme reddedilir (skor eşiği 55/120) — eşleşme yoksa uygulama kendi çizilmiş rozetini kullanır, isim uydurulmaz
- ✓ Logo kaynağı yalnızca `*.mzstatic.com` HTTPS; 100×100 logo 512×512'ye yükseltilir (`isAllowedArtwork`, `upscale`)
- ✓ Logo önbelleği cihazda 30 gün (`gardiyan-app-catalog-v1`), tek render'da en fazla 6 sorgu, ayarlardan kapatılabilir
- ✓ Sunucu tarafı yedek uç: `GET /v1/apps/lookup` + D1 `app_catalog_cache`; Apple, Cloudflare çıkış IP'lerini 429 ile sınırladığı için varsayılan yol cihazdan doğrudan sorgu
- ◐ Android `PackageManager` ile kurulu uygulama simgesinin yerelden okunması: Kotlin modülü yazıldı (`modules/usage-stats/android/.../AppIconLoader.kt`, 96px PNG data URI, LruCache) — bu ortamda derlenmedi, cihazda doğrulanmadı
- ✗ iOS'ta üçüncü taraf uygulama simgeleri: platform API'si vermiyor (yalnızca Screen Time / Family Controls kapsamındaki kendi seçimleriniz) — ürün metninde yazılı

---

## Sıradaki adımlar (öncelik sırası)

0. **İstemci ekranlarını yeni API uçlarına bağlama** — limitler (`/v1/limits`), başarımlar (`/v1/achievements`), yarışmalar (`/v1/challenges`), ayarlar (`/v1/settings`). Uçlar canlı ve test edildi; eksik olan ekran bağlantısı.
1. **Supabase bağlantısı (opsiyonel)** — `EXPO_PUBLIC_SUPABASE_URL` ve `EXPO_PUBLIC_SUPABASE_ANON_KEY` girilip `supabase/migrations/*.sql` uygulanınca kısmi olan 9 satır canlıya döner. Adımlar: [`docs/SUPABASE-KURULUM.md`](docs/SUPABASE-KURULUM.md).
2. **Parola sıfırlama + hesap silme arayüzü** — kimlik doğrulamayı tamamlar (küçük iş, büyük eksik).
3. **#7 kilitleme** — ürünün asıl vaadi; Android `AccessibilityService` ile başlanır, iOS `ManagedSettings`.
4. **XP olaylarının bağlanması** — hedef kaçırma/odak/görev olayları `award_xp` RPC'sine bağlanır; istemci XP göndermez.
5. **Sosyal tamamlama** — gelen istekler, arkadaş listesi, haftalık yarışma ekranı.
6. **CI + E2E** — her push'ta `tsc` ve testler.
7. **Premium satın alma** — mağaza hesapları hazır olduğunda RevenueCat + sunucu webhook.
