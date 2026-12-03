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

**Özet:** 105 ✓ · 24 ◐ · 89 ✗ · ek fikir havuzunda 130+ ✗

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

## 9. Bildirim, derin bağlantı, analitik, hata izleme

- ✓ Yerel bildirim planı: haftanın yedi günü farklı metin, üye ve misafir için ayrı dil (`src/features/notifications/copy.ts`); izin yoksa hiçbir şey zamanlanmaz ve ekran bunu söyler
- ✓ Sık geri çağırma takvimi: 1–7. günlerin her biri, ardından 10/14/21/30. gün; 2/5/10/21. günlerde dört saat sonra ikinci hatırlatma. Sık modda 15, sakin modda 4 bildirim — iOS'un 64 bekleyen bildirim sınırının altında (`reviveSlots` in `targets.ts`)
- ✓ Bildirime dokunma yönlendirmesi: yerel bildirim ve OneSignal aynı çözümleyiciyi kullanır; beyaz liste dışı ekran, bilinmeyen sorgu parametresi ve enjeksiyon denemesi yönlendirilmez (`tap.ts`, `targets.ts`)
- ✓ Uygulama kapalıyken gelen bildirime dokunma: açılışta son yanıt bir kez işlenir ve temizlenir; aynı bildirim iki kanaldan gelirse 4 saniyelik imza kümesi çift yönlendirmeyi engeller
- ✓ Her yerel bildirim hedef ekranı taşır: günlük hatırlatma günün konusuna (ana sayfa / kullanım / odak / hedef / rapor), geri çağırma ana sayfaya, 7. günden sonraki misafir daveti giriş ekranına gider
- ✓ Sunucu push geri çağırma işi: her gün 15:15 UTC (18:15 İstanbul) cron, son 2 gündür görünmeyen kullanıcılar; 2–3 / 4–6 / 7+ gün gruplarına ayrı metin, kullanıcı başına 48 saatte bir, `users.last_seen_at` ve `last_push_at` ile (`lib/push.ts`, migration 0008)
- ✓ `POST /v1/push/test` (kendine test push'u) ve `GET /v1/push/status` (anahtar durumu, son görülme, son push)
- ◐ OneSignal REST anahtarı Cloudflare'e yazılması bekliyor — anahtar yoksa sunucu push'u sessizce atlanır, yerel bildirimler çalışmaya devam eder
- ✗ Bildirim aksiyon düğmeleri (1 saat ertele, bugün sessiz, "hedefe git")
- ✗ Zengin push: görsel, büyük metin, özel ses, bildirim grubu
- ✗ Sessiz saatler (23:00–08:00 arasında gönderim yok) ve hafta sonu farklı saat
- ✗ Bildirim sıklığını açılma oranına göre ayarlayan öğrenme
- ✗ Bildirim geçmişi (uygulama içi gelen kutusu) ve okunmadı sayacı
- ✗ Push teslim/açılma panosu (OneSignal raporları)
- ✗ Analitik (PostHog)
- ✗ Hata izleme (Sentry)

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

## 13. Bildirim ve yeniden kazanım — fikir havuzu

Amaç: kullanıcıyı suçlamadan geri getirmek. Her satır bağımsız teslim edilebilir.

- ✗ Uygulama içi gelen kutusu: son 30 bildirim, okundu işareti, tek ekranda toplu "hepsini okundu" (`notifications` ekranına sekme)
- ✗ İzin öncesi yumuşak kart: sistem izni istemeden önce "günde tek hatırlatma" vaadi; reddedilirse 7 gün sormama
- ✗ Seri koruma bildirimi: akşam 20:30'da hedef tutulmadıysa "20 dakika kaldı" (yalnızca kullanıcı açtıysa)
- ✗ Limit yaklaşma bildirimi: uygulama limitinin %80'inde, günde en fazla bir kez
- ✗ Odak bitiş bildirimi + "5 dakika daha" aksiyonu (kategori bazlı buton)
- ✗ Haftalık özet e-postası: OneSignal Email altyapısı hazır, şablon ve tercih anahtarı yok
- ✗ Sessiz saatler ve "tatil modu" (belirli tarih aralığında hiç bildirim)
- ✗ Bildirim dili: push metinleri şu an TR; `en` başlık/gövde ayrımı OneSignal `headings`/`contents` ile tamamlanacak
- ✗ Konum veya takvim tetiklemeli hatırlatma (izin verilirse): "eve varınca", "ders bitince"
- ✗ Takılıp kalan plan tespiti: izin sonradan kapatıldıysa uygulama içi uyarı (kısmen var: `NotificationNudge`)
- ✗ A/B test altyapısı: metin, saat ve sıklık varyantları; sonuç D1'de `notification_experiments` tablosunda

## 14. Derin bağlantı, davet ve paylaşım

- ✓ Uygulama içi şema hedefleri (`dijitalgardiyan://reports?week=...`) ve güvenli çözümleme
- ✗ Evrensel bağlantı: `dijitalgardiyan.app` için `assetlinks.json` ve `apple-app-site-association`, doğrulama testi
- ✗ Davet bağlantısı: `?ref=<username>` ile açılışta arkadaş isteği önerisi (API hazır: `/v1/friends/request`)
- ✗ Paylaşılabilir haftalık özet kartı: PNG üretimi (`expo-print`/Skia), WhatsApp/X paylaşımı
- ✗ QR ile eşleştirme: aile/arkadaş ekleme, ekran görüntüsü yerine canlı kamera
- ✗ Bağlantıya tıklanınca kurulu değilse mağaza yönlendirmesi + web'e düşme sayfası
- ✗ Derin bağlantı uçtan uca testleri (Maestro akışı + API)

## 15. Ekran süresi ve kilitleme — ürünün asıl vaadi

- ◐ Android `AccessibilityService` ile engelleme ekranı: kod ve izin akışı var, cihazda derlenip denenmedi
- ◐ iOS `FamilyControls` / `ManagedSettings` / `DeviceActivity`: uzantı iskeleti var, Apple onayı ve cihaz testi yok
- ✗ Zamanlama: okul saatleri, uyku saatleri, hafta sonu farklı limit
- ✗ Uygulama grubu limiti ("sosyal medya toplam 1 saat")
- ✗ İzinli uygulamalar ve acil durum muafiyeti (arama, harita, sağlık)
- ✗ "Bir kez daha 5 dakika" kuralı ve günlük ekstra süre hakkı
- ✗ Otomatik limit önerisi: son 14 günün gerçek kullanımından
- ✗ Hile tespiti: cihaz saati değişimi, izin kapatma, uygulama silme sinyalleri
- ✗ Kullanım sayacı overlay'i (kalan süre kayan balon)
- ✗ Çoklu cihaz senkronu: telefonda başlayan oturum tablette devam eder
- ✗ Ebeveyn şifresi sıfırlama akışı (şifre unutulursa e-posta ile)
- ✗ Kilitleme istatistiği: "bu hafta kaç kez durduruldun" ve kurtarma oranı

## 16. Aile, çocuk ve eğitim

- ✗ Ebeveyn–çocuk eşleştirme: 6 haneli davet kodu, veli onayı, tek hesapta çoklu çocuk profili
- ✗ Aile panosu: çocuk başına günlük/heftalık özet, birlikte hedef
- ✗ Haftalık aile raporu e-postası (pazar akşamı)
- ✗ Öğretmen/sınıf modu: okul kodu ile sınıf panosu, sıralama kapatılabilir
- ✗ 13 yaş altı için veli onayı ve KVKK uyumlu veri minimizasyonu
- ✗ Aile liderlik tablosu (çocuklar arası, baskı kurmayan puanlama)
- ✗ Okul saatinde otomatik odak modu (takvim + konum izniyle)

## 17. Yapay zekâ ve kişiselleştirme

- ✗ Haftalık koç özeti: kural tabanlı içgörü üretimi (LLM'e hazır, maliyet sıfır) — "en çok artan uygulama", "en iyi gün", "hedefe kalan"
- ✗ Serbest metinli koç: "bu hafta neden arttı?" sorusuna cihazda özetlenmiş veriyle yanıt; sunucuya ham kullanım verisi gitmez
- ✗ Hedef önerisi: yaş grubu, cihaz ve geçmiş kullanımdan başlangıç hedefi
- ✗ Akıllı mola: uzun oturumda 25/5 döngüsü önerisi
- ✗ Nefes ve odak sesleri: 3 ambiyans, çevrimdışı paket
- ✗ Kişisel kurtarma planı: seri bozulunca 3 adımlı geri dönüş
- ✗ Model çağrısı için maliyet/gizlilik sınırı ve kapatma anahtarı (ayarlarda)

## 18. Sosyal ve topluluk

- ◐ Arkadaşlar: arama, istek, kabul ve listeleme uçları canlı; ekranlarda gelen istekler ve liste eksik
- ✗ Haftalık meydan okuma akışı: katıl, davet et, bitişte sonuç kartı
- ✗ Takım yarışması (3–5 kişi, toplam puan)
- ✗ Rozet vitrini ve paylaşılabilir başarım kartı
- ✗ Seri arkadaşı: bir arkadaşınla ortak seri, kopunca ikisi de görür
- ✗ Topluluk hedefleri ("bu hafta 10.000 odak dakikası")
- ✗ Engelleme, şikayet ve moderasyon akışı
- ✗ Gizlilik anahtarı: sıralamada görünmeme (API'de var), arkadaş dışına kapalı profil

## 19. Platform, erişilebilirlik, yerelleştirme

- ✓ TR/EN sözlük eşliği ve eksik anahtar testi
- ✗ Üçüncü dil (de/ar/ru): altyapı hazır, metin yok; Arapça için RTL düzeni
- ✗ Ekran okuyucu denetimi: VoiceOver/TalkBack ile tüm akışların gezilmesi
- ✗ Büyük yazı tipi ölçeği ve dar ekran (320 dp) denetimi
- ✗ Katlanabilir/tablet iki sütun düzeni (rapor + liste)
- ✗ Ana ekran widget'ı: bugünün süresi ve hedef halkası (Android App Widget / iOS WidgetKit)
- ✗ Wear OS / watchOS: kalan süre ve odak başlatma
- ✗ Siri kısayolu / Google Assistant: "odak başlat"
- ✗ Web panosu: mevcut `export:web` çıktısı üzerine giriş ve rapor ekranı
- ✗ Bildirim sesi ve titreşim tercihi (sistem ayarına ek olarak uygulama içi)

## 20. Altyapı, güvenlik, uyum

- ✓ D1 şeması, migration'lar ve canlı Worker; hız sınırlama; JWT + iptal edilebilir oturum
- ✓ Veri dışa aktarma (`/v1/me/export`) ve hesap silme
- ◐ İzleme: `[observability]` açık, ancak Sentry/uptime uyarısı yok
- ✗ Yedekleme: günlük D1 export'unun R2'ye alınması ve geri yükleme provası
- ✗ Gizli anahtar rotasyonu ve depoda secret tarama (gitleaks) CI adımı
- ✗ WAF, Turnstile (kayıt/giriş formu) ve bot koruması
- ✗ KVKK aydınlatma metni, açık rıza kaydı, veri saklama süresi (kullanım 120 gün) ve otomatik silme işi
- ✗ Çerez/izleme yok beyanı ve mağaza gizlilik etiketleri
- ✗ Yönetim paneli: kullanıcı arama, push gönderme, hata/kota görünümü
- ✗ Çoklu bölge / D1 read replica (kullanıcı arttığında)
- ✗ E-posta değiştirme, hesap birleştirme, 2FA, oturum/cihaz listesi
- ✗ CI'da E2E: Maestro akışı + canlı API duman testi her push'ta

## 21. Büyüme, mağaza ve iş modeli

- ✗ Mağaza hazırlığı: ekran görüntüleri, tanıtım videosu, ASO anahtar kelimeleri, yaş derecelendirmesi
- ✗ EAS Build + imzalama + TestFlight/Play iç test
- ✗ Premium satın alma: RevenueCat + sunucu webhook; yıllık plan ve aile planı
- ✗ Deneme süresi, kampanya kodu ve indirim akışı
- ✗ Paywall A/B testi ve fiyat denemesi
- ✗ Referans programı: davet eden ve edilen için XP/plus gün
- ✗ Destek: SSS sayfası, e-posta desteği, uygulama içi geri bildirim
- ✗ KPI panosu: D1/D7 tutma, bildirim açılma oranı, ilk hafta hedef tutma, dönüşüm

## 22. Ölçülecek metrikler

| Metrik | Neden | Kaynak |
| --- | --- | --- |
| D1 / D7 tutma | Ürünün gerçek sağlığı | oturum + `/v1/me` son görülme |
| Bildirim açılma oranı | Metin/saat kalibrasyonu | OneSignal raporu + `kind` alanı |
| Geri çağırma sonrası 24 saatte dönüş | Push'un işe yarayıp yaramadığı | `last_seen_at` farkı |
| İlk hafta hedef tutma | Onboarding kalitesi | `daily_usage` |
| Odak oturumu tamamlama | Kilitleme vaadi | `/v1/focus` |
| Premium dönüşüm | İş modeli | `subscriptions` + mağaza |
| Kilit ekranında durdurulma | Ürünün asıl etkisi | native modül olayları |

---

## Sıradaki adımlar (öncelik sırası)

**P0 — bu hafta (yayına çıkmadan)**

1. **Cloudflare gizli değişkenleri** — `ONESIGNAL_APP_ID` ve `ONESIGNAL_REST_API_KEY` yaz, `POST /v1/push/test` ile doğrula. Anahtar yoksa sunucu push'u atlanır; yerel plan çalışır.
2. **Migration 0008** — `last_seen_at`, `last_push_at` sütunları; ardından cron'un ilk çalışmasını izle.
3. **Yeni native build** — bildirim dokunma yönlendirmesi ve OneSignal click dinleyicisi JS'te; yine de `expo-notifications` sürümü ve kanal ayarları için build alınmalı.
4. **Cihazda doğrulama listesi** — bildirim gelir, dokununca doğru ekran açılır, uygulama kapalıyken de açılır, 15 bildirim zamanlanır, misafir 7. günden sonra girişe gider.

**P1 — iki hafta içinde**

5. **Bildirim aksiyonları** — "1 saat ertele", "bugün sessiz" ve kategori bazlı hızlı git.
6. **Sessiz saatler + hafta sonu farklı saat** — plan `targets.ts` içinde saf fonksiyonla üretilsin, test edilsin.
7. **Uygulama içi gelen kutusu** — son 30 bildirim, okundu sayacı.
8. **Bildirim analitiği** — `kind`/`route` alanlarıyla açılma oranı; PostHog yerine önce D1 tabanlı hafif sayaç.
9. **Arkadaş ekranları** — gelen istekler, liste, silme; uçlar hazır.
10. **Haftalık özet e-postası** — OneSignal Email şablonu + tercih anahtarı.

**P2 — bir ay içinde**

11. **Kilitleme yürütmesi (Android)** — AccessibilityService ile gerçek engelleme; cihazda uçtan uca.
12. **iOS Screen Time** — Apple yetkisi, `DeviceActivity` raporu, `ManagedSettings` kalkanı.
13. **Paylaşılabilir haftalık kart + davet bağlantısı** — büyüme için en düşük maliyetli iki adım.
14. **Üçüncü dil ve RTL** — sözlük eklendiğinde testler eksik anahtarı yakalar.
15. **Sentry + uptime uyarısı + D1 yedekleme** — sessiz arıza riskini kaldır.

**P3 — çeyrek hedefi**

16. **Aile modu** — ebeveyn-çocuk eşleştirme, aile panosu, KVKK akışı.
17. **Premium** — RevenueCat, yıllık ve aile planı, webhook ile sunucu yetkisi.
18. **Widget + Wear OS** — kalan süre ve odak başlatma.
19. **Öğretmen/sınıf modu** — okul kodu, sınıf panosu.
20. **Mağaza yayını** — EAS Build, TestFlight/Play iç test, ASO.

---

# Ek fikir havuzu (v0.2 → v2.0)

Aşağıdaki liste, ürünün bugünkü çekirdeğinin üzerine kurulabilecek genişleme
alanlarını tek yerde toplar. Her satır bağımsız bir iş paketi olarak
planlanabilir. Etiketler: **P0** (ürünü çalışır tutmak için), **P1** (kısa
vade, yüksek etki), **P2** (orta vade), **P3** (vizyon / deney).

## 23. Kilitleme motorunu derinleştirme (ürünün asıl vaadi)

- ✗ **Zaman pencereli kilit** — "22:00–07:00 arası hiç açılmasın" kuralı; gün ve hafta sonu ayrımı. `GuardianPolicyStore` içinde kural listesi, `LimitEvaluator`'a yeni `BlockReason.SCHEDULE`. **P0**
- ✗ **Kademeli kilit** — 30 dk kullanım → 5 dk mola → 30 dk → 15 dk mola. Döngü motoruna çok aşamalı zincir (`CycleEngine.stages`). **P1**
- ✗ **Toplu (tüm uygulamalar) mod** — "sosyal medya kategorisi" gibi hazır gruplarla tek dokunuşta kilit. `src/features/apps/catalog.ts` kategorileriyle beslenir. **P1**
- ✗ **Kilit ekranında nefes egzersizi** — 4-7-8 döngüsü, 30 saniyelik animasyon; hareket kapalıyken sade sayaç. `BlockOverlayActivity` içinde Compose/View animasyonu. **P2**
- ✗ **Kilit ekranında "neden kilitli" hikâyesi** — hedef, seri ve bugünkü kazanç tek cümlede; veri `GuardianPolicyStore` + günlük özetten. **P1**
- ✗ **Panik / acil açma** — 3 dakika, günde 1 kez, ebeveyn şifresiyle; kötüye kullanım günlüğe yazılır. **P2**
- ✗ **Şifre yerine biyometri** — `BiometricPrompt`; ebeveyn parmak izi ile açma. **P2**
- ✗ **Uygulama içi kilit (in-app)** — tarayıcıda belirli alan adlarını engelleme (erişilebilirlik ile URL okuma). **P3**
- ✗ **Bildirim susturma modu** — kilitliyken seçili uygulamaların bildirimlerini gizleme (NotificationListener). **P3**
- ✗ **Kilit atlatma tespiti** — ayarların kapatılması, saat değişimi, uygulama kaldırma denemesi; ebeveyne rapor. **P2**
- ✗ **Kilit süresi dolunca kutlama** — kısa konfeti + XP; hareket kapalıysa yalnızca metin. **P2**
- ✗ **Widget'tan kilit başlatma** — ana ekran widget'ında "25 dk odak" düğmesi. **P2**
- ✗ **Kilit servisi kendi kendini onarma** — heartbeat 30 sn yoksa `WorkManager` ile yeniden bağlanma denemesi ve kullanıcıya tek dokunuşluk bildirim. **P0**
- ✗ **Cihaz yeniden başlatma sonrası doğrulama** — boot'tan sonra erişilebilirlik servisinin gerçekten bağlandığını ölç, olmazsa bildir. **P0**

## 24. Odak modu ve zaman yönetimi

- ✗ **Pomodoro zinciri** — 25/5 × 4, uzun mola; oturum geçmişi ve seri. **P1**
- ✗ **Odak sesleri** — yağmur, kafe, beyaz gürültü; çevrimdışı dosyalar, ses seviyesi denetimi. **P2**
- ✗ **Odak arkadaşı** — aynı anda odaklanan arkadaşla canlı sayaç (Supabase realtime yerine D1 + polling). **P3**
- ✗ **Takvim entegrasyonu** — toplantı saatlerinde otomatik odak, `expo-calendar`. **P2**
- ✗ **Odak hedefi ve ödül** — haftalık 10 saat odak → rozet + tema kilidi açma. **P1**
- ✗ **Mola hatırlatması** — 50 dk kesintisiz kullanımda nazik mola kartı (sallama kartıyla aynı katman). **P2**
- ✗ **Uyku modu** — yatmadan önce ekran süresi özeti + "yarın hedefin" kartı. **P2**
- ✗ **Sabah ritüeli** — günün ilk açılışında 10 saniyelik niyet ekranı. **P3**
- ✗ **Odak istatistiği ısı haritası** — 12 haftalık grid, saat bazlı yoğunluk. **P1**

## 25. Bildirim ve geri kazanım (genişletilmiş)

- ✗ **Bildirim aksiyonları** — "1 saat ertele", "bugün sessiz", "kilidi aç" (izinliyse). `expo-notifications` category + Android action. **P1**
- ✗ **Sessiz saatler** — 23:00–08:00 arası hiç bildirim yok; plan üretimi saf fonksiyon + test. **P1**
- ✗ **Hafta sonu farklı saat** — cumartesi/pazar için ayrı hatırlatma saati. **P2**
- ✗ **Akıllı gönderim zamanı** — kullanıcının son 14 gündeki açılış saatlerine göre en uygun dilim (cihazda hesaplanır). **P3**
- ✗ **Uygulama içi gelen kutusu** — son 30 bildirim, okundu sayacı, "hepsini okundu" işaretle. **P1**
- ✗ **Bildirim analitiği** — `kind`/`route` bazlı gönderim/açılma oranı; D1'de hafif sayaç tablosu. **P2**
- ✗ **Push kimlik eşleme sağlığı** — OneSignal `external_id` eşleşmeyen cihazları tespit edip yeniden bağla. **P0**
- ✗ **Zengin push** — büyük görsel, buton, ses; OneSignal `big_picture` alanı. **P2**
- ✗ **Web push** — PWA bildirimleri; `onesignal-expo-plugin` dışında web SDK. **P3**
- ✗ **E-posta özeti** — haftalık rapor + "seni özledik" dizisi; OneSignal Email şablonları. **P2**
- ✗ **SMS/WhatsApp kanalı** — yalnızca kritik uyarılar (kilit atlatma) için. **P3**
- ✗ **Bildirim dili kişiselleştirme** — "sert / nazik / espirili" ton seçimi. **P2**
- ✗ **A/B test altyapısı** — metin ve saat varyantları, D1'de deney tablosu. **P3**
- ✗ **Geri kazanım serisi** — 3 gün üst üste dönen kullanıcıya özel "hoş geldin" akışı. **P2**

## 26. Oyunlaştırma ekonomisi

- ✗ **XP mağazası** — tema, çıkartma, çerçeve, illüstrasyon paketi; XP ile alım. **P1**
- ✗ **Günlük görev üretimi** — 3 görev, zorluk seviyesine göre; sunucuda üretilip imzalanır. **P1**
- ✗ **Haftalık lig** — bronz/gümüş/altın; arkadaş ve global tablo. **P2**
- ✗ **Seri dondurucu** — 1 gün kaçırma hakkı, XP ile satın alma. **P2**
- ✗ **Rozet koleksiyonu** — 40+ rozet, nadirlik dereceleri, vitrin. **P1**
- ✗ **Meydan okuma şablonları** — "3 gün sosyal medya yok", "günde 2 saat altı"; katılım ve sonuç. **P1**
- ✗ **Takım meydan okuması** — 5 kişilik takım, toplu hedef. **P3**
- ✗ **Seviye atlama sinematiği** — kısa, atlanabilir; hareket kapalıysa statik kart. **P2**
- ✗ **Sezonluk etkinlik** — yaz/okul dönemi temaları, sınırlı rozetler. **P3**
- ✗ **Ebeveyn onaylı ödül** — "1 saat ekstra" jetonu, ebeveyn panelinden onay. **P2**

## 27. Raporlar, veri ve içgörü

- ✗ **Haftalık PDF raporu** — marka kimliğine uygun, paylaşılabilir; `expo-print` hazır. **P1**
- ✗ **Aylık trend raporu** — kategori bazlı değişim, en çok artan uygulama. **P1**
- ✗ **Karşılaştırma** — "geçen haftaya göre %18 azaldı" kartı. **P1**
- ✗ **Uygulama kategorisi analizi** — oyun, sosyal, video, üretkenlik kırılımı. **P1**
- ✗ **İlk açılış / son kapanış** — günün ritmi grafiği. **P2**
- ✗ **Bildirim sayısı analizi** — hangi uygulamadan kaç bildirim (NotificationListener, izinli). **P3**
- ✗ **Uyku ve ekran ilişkisi** — gece kullanımı ile ertesi gün yorgunluk tahmini (anket tabanlı). **P3**
- ✗ **Veri dışa aktarma** — CSV/JSON/PDF, tarih aralığı seçimi. **P1**
- ✗ **Panorama ekranı** — tabletlerde iki sütunlu rapor düzeni. **P2**
- ✗ **AI yorumu** — haftalık veriden 3 cümlelik içgörü; cihazda şablon, sunucuda isteğe bağlı LLM. **P2**

## 28. Aile ve ebeveyn modu

- ✗ **Aile hesabı** — ebeveyn ve çocuk rolleri, davet kodu, tek fatura. **P1**
- ✗ **Aile panosu** — çocukların günlük özeti, kilit durumu, son 7 gün. **P1**
- ✗ **Uzaktan kilit** — ebeveyn telefondan çocuğun cihazına kilit koyar (push + yerel uygulama). **P2**
- ✗ **Onay akışları** — "30 dk ekstra iste" → ebeveyne bildirim → tek dokunuş onay. **P2**
- ✗ **Okul saatleri** — ders programına göre otomatik kilit. **P2**
- ✗ **Konum ipucu** — yalnızca acil durumda, açık rıza ile (KVKK metni şart). **P3**
- ✗ **Kardeş profilleri** — her çocuğa ayrı hedef ve tema. **P3**
- ✗ **Ebeveyn raporu e-postası** — haftalık özet, PDF eki. **P2**
- ✗ **Aile meydan okuması** — birlikte ekransız akşam hedefi. **P3**
- ✗ **KVKK / COPPA akışı** — veli onayı, veri minimizasyonu, silme hakkı. **P0**

## 29. Yapay zekâ ve kişiselleştirme

- ✗ **Kişisel plan önerisi** — 14 günlük veriden hedef önerisi; cihazda kural motoru. **P1**
- ✗ **Akıllı kilit önerisi** — en çok zaman kaybettiren uygulamayı öne çıkar. **P1**
- ✗ **Sohbet koçu** — "bugün neden zorlandım?" günlük yansıma; şablon + opsiyonel LLM. **P2**
- ✗ **Sesli koç** — TTS ile sabah niyeti, 30 saniye. **P3**
- ✗ **İçerik özeti** — haftalık raporun 3 maddelik özeti. **P2**
- ✗ **Risk tahmini** — seri bozulma olasılığı; müdahale bildirimi. **P3**
- ✗ **Kişisel tema üretimi** — renk paleti önerisi, kullanıcı onayıyla. **P3**
- ✗ **Görsel üretimi** — başarı kartları için AI illüstrasyon (önbelleklenir). **P3**
- ✗ **Sesli günlük** — 30 saniyelik sesli not, cihazda saklanır. **P3**
- ✗ **Gizlilik ilkesi** — AI özellikleri varsayılan kapalı, açık rıza, cihaz içi öncelik. **P0**

## 30. Sosyal, topluluk ve büyüme

- ✗ **Arkadaş ekranları** — istek, liste, silme; uçlar hazır. **P1**
- ✗ **Davet bağlantısı** — `gardiyan://invite/CODE`, davet eden ve edilen XP alır. **P1**
- ✗ **Paylaşılabilir haftalık kart** — 1080×1920 görsel, marka kimliği. **P1**
- ✗ **Topluluk akışı** — başarı hikâyeleri, moderasyon ve raporlama. **P3**
- ✗ **Meydan okuma keşfi** — popüler ve yeni meydan okumalar. **P2**
- ✗ **Okul / sınıf modu** — öğretmen kodu, sınıf panosu, anonim sıralama. **P3**
- ✗ **İş yeri modu** — ekip odak saati, takvim entegrasyonu. **P3**
- ✗ **Referans programı** — 3 davet = 1 ay premium. **P2**
- ✗ **App Store / Play puanlama istemi** — doğru anda, tek seferlik. **P1**
- ✗ **Web sitesi ve blog** — SEO için ekran süresi rehberleri; ayrı statik site. **P2**
- ✗ **Basın kiti** — logo, ekran görüntüleri, tek sayfalık tanıtım. **P3**
- ✗ **Topluluk moderasyonu** — şikâyet, engelleme, içerik kuralları. **P3**

## 31. Platform, erişilebilirlik, yerelleştirme

- ✗ **iOS Screen Time** — FamilyControls yetkisi, DeviceActivity raporu, ManagedSettings kalkanı. **P1**
- ✗ **Web PWA** — yükleme, çevrimdışı, ana ekran kısayolları. **P2**
- ✗ **Wear OS** — kalan süre ve odak başlatma. **P3**
- ✗ **Widget (Android/iOS)** — kalan süre, seri, hızlı odak. **P2**
- ✗ **Hızlı ayarlar kutucuğu** — "25 dk odak" tek dokunuş. **P2**
- ✗ **Kısayollar (iOS) / Tasker** — otomasyon tetikleri. **P3**
- ✗ **Ekran okuyucu tam desteği** — tüm ikonlar `accessibilityLabel`, odak sırası, canlı bölge duyuruları. **P0**
- ✗ **Büyük yazı / ölçek testi** — 1.3× ve 2× font ölçeğinde düzen kontrolü. **P0**
- ✗ **Renk körlüğü modu** — desen + etiket ile renk dışı ayrım. **P1**
- ✗ **Dokunma hedefi denetimi** — 48 dp altı hiçbir hedef kalmayana kadar otomatik test. **P0**
- ✗ **Üçüncü dil: Almanca** — sözlük + tarih/sayı biçimi. **P2**
- ✗ **Arapça / RTL** — `I18nManager`, ayna düzen testi. **P3**
- ✗ **Türkçe büyük harf ve çoğul kuralları** — `i/İ` dönüşümü, çoğul yardımcısı. **P2**
- ✗ **Sesli geri bildirim** — kilit açıldığında kısa sesli ipucu (opsiyonel). **P3**

## 32. Altyapı, güvenlik, uyum

- ✗ **Sentry** — JS + native çökme izleme, sürüm etiketi. **P1**
- ✗ **Uptime izleme** — Worker `/health` için 5 dakikalık kontrol + e-posta uyarısı. **P1**
- ✗ **D1 yedekleme** — günlük `wrangler d1 export`, R2'ye şifreli kopya. **P0**
- ✗ **Şifreleme** — hassas yerel veriler `expo-secure-store` + Android Keystore. **P1**
- ✗ **Hız sınırı genişletmesi** — IP + kullanıcı bazlı, uç başına kota. **P1**
- ✗ **Denetim günlüğü** — ebeveyn işlemleri, kilit değişiklikleri. **P2**
- ✗ **Veri saklama politikası** — 90 gün ham veri, sonra toplulaştırma. **P1**
- ✗ **KVKK aydınlatma + açık rıza ekranı** — ilk açılışta, sürüm kaydı. **P0**
- ✗ **Hesap silme doğrulaması** — e-posta onayı + 30 gün geri alma. **P1**
- ✗ **Gizlilik politikası ve kullanım şartları** — uygulama içi ve web. **P0**
- ✗ **Bağımlılık güncelleme otomasyonu** — Renovate/Dependabot, haftalık. **P1**
- ✗ **CI genişletmesi** — Jest bileşen testleri, Maestro akışı, APK imza doğrulaması. **P1**
- ✗ **Performans bütçesi** — açılış 1.2 sn altı, ilk etkileşim 2 sn; CI'da ölçüm. **P2**
- ✗ **Erişilebilirlik otomasyonu** — `eslint-plugin-react-native-a11y` + özel kural. **P2**
- ✗ **Şema doğrulama** — Worker uçlarında `zod` benzeri hafif doğrulayıcı. **P2**
- ✗ **Kademeli dağıtım** — Play iç test → kapalı test → üretim. **P1**

## 33. İş modeli ve mağaza

- ✗ **RevenueCat entegrasyonu** — aylık/yıllık, aile planı, geri yükleme. **P1**
- ✗ **Ücretsiz/premium ayrımı** — kilit sayısı, rapor geçmişi, tema. **P1**
- ✗ **Webhook ile sunucu yetkisi** — satın alma doğrulaması, sahtekârlık önleme. **P2**
- ✗ **Deneme akışı** — 7 gün, hatırlatma ve iptal kolaylığı. **P1**
- ✗ **Mağaza görselleri** — 6 ekran görüntüsü, kısa video, açıklama metni. **P1**
- ✗ **ASO** — anahtar kelime seti, yerelleştirilmiş başlık. **P2**
- ✗ **Play Console veri güvenliği formu** — kullanım verisi beyanı. **P0**
- ✗ **Kurumsal plan** — okul/iş yeri lisansı, fatura. **P3**
- ✗ **Bağış / açık kaynak modeli** — çekirdek ücretsiz, eklentiler ücretli. **P3**
- ✗ **Yerel ödeme** — Türkiye için IAP dışı alternatifler (mevzuata uygun). **P3**

## Faz planı

| Faz | Sürüm | Kapsam | Çıkış ölçütü |
| --- | --- | --- | --- |
| 1 | 0.2 | Açılış ekranı, hareket ayarı, buton ölçüleri, kilit döngüsü teşhisi | Yeni APK, cihazda kilit döngüsü çalışıyor |
| 2 | 0.3 | Bildirim sıklığı + dokunma yönlendirmesi, sunucu push anahtarı, gelen kutusu | Push testi başarılı, 26 yerel bildirim |
| 3 | 0.4 | Zaman pencereli kilit, kademeli döngü, kilit atlatma tespiti | Kilit kuralları uçtan uca |
| 4 | 0.5 | Rapor PDF, haftalık kart, XP mağazası, rozetler | Paylaşım akışı çalışıyor |
| 5 | 0.6 | Aile modu, uzaktan kilit, onay akışları | İki cihazla uçtan uca test |
| 6 | 1.0 | iOS Screen Time, mağaza yayını, premium | İlk üretim sürümü |

## Ölçülecek metrikler (genişletilmiş)

- Aktivasyon: izin verenlerin oranı, ilk kilidi kuranların oranı
- Elde tutma: D1 / D7 / D30, bildirim açılma oranı
- Ürün: günlük kilit sayısı, ortalama odak süresi, seri uzunluğu
- Kalite: çökme oranı, ANR, açılış süresi, kilit servisi çalışma oranı
- Gelir: deneme → ücretli dönüşüm, aylık yenileme, iade oranı
- Destek: kişi başı ticket, ilk yanıt süresi, en sık 5 sorun
