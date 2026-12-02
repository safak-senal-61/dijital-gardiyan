# Cloudflare API (Workers + D1)

Uygulamanın veri katmanı Cloudflare Workers üzerinde çalışır: kimlik doğrulama,
günlük kullanım kaydı, XP, haftalık sıralama, arkadaşlıklar ve premium yetkisi.
Kod `workers/api/` altındadır; harici paket bağımlılığı yoktur (Web Crypto + D1).

## Neden Worker

- Supabase anahtarları olmadan da uygulama gerçek hesaplarla çalışabiliyor.
- XP, seviye ve sıralama puanı **sunucuda** hesaplanır; istemci miktar göndermez.
- Tek bir `EXPO_PUBLIC_API_URL` değişkeniyle istemci Worker'a döner; Supabase
  kod yolu da korunur (API adresi boşsa Supabase kullanılır).

## Uç noktalar

| Yöntem | Yol | Açıklama |
| --- | --- | --- |
| GET | `/healthz` | Worker + D1 sağlık kontrolü |
| POST | `/v1/auth/signup` | Kayıt (`email`, `username`, `password`) → JWT |
| POST | `/v1/auth/login` | Giriş → JWT |
| POST | `/v1/auth/logout` | Oturumu sunucuda iptal eder |
| GET | `/v1/me` | Kullanıcı + profil |
| DELETE | `/v1/me` | Hesabı ve tüm verileri siler |
| POST | `/v1/usage/daily` | Günlük kullanım upsert (tarih/üst sınır doğrulamalı) |
| GET | `/v1/usage/daily?from&to` | Kayıtlı günleri okur |
| GET | `/v1/xp` | Toplam XP + seviye |
| POST | `/v1/xp/claim` | Son 7 günün gerçek verisinden XP hesaplar (istemci miktar göndermez) |
| GET | `/v1/leaderboard?week` | Haftalık sıralama (hedef %40, odak %30, görev %20, gelişim %10) |
| GET | `/v1/friends/search?q` | Kullanıcı adı araması |
| POST | `/v1/friends/request` | Arkadaşlık isteği |
| GET | `/v1/friends/requests` | Gelen bekleyen istekler |
| POST | `/v1/friends/accept` | İsteği kabul eder |
| GET | `/v1/friends` | Kabul edilmiş arkadaş listesi |
| DELETE | `/v1/friends?username=` | Arkadaşı çıkarır (bekleyen isteği de iptal eder) |
| GET | `/v1/entitlement` | Premium yetkisi (sunucu kaydından) |
| GET | `/v1/settings` | Kullanıcı ayarları (hedef, dil, tema, bildirim/gizlilik) |
| POST | `/v1/settings` | Ayar günceller; hedef `profiles` tablosuna da yazılır |
| POST | `/v1/usage/apps` | Uygulama bazlı günlük kullanım upsert (gün toplamı ≤ 24 saat) |
| GET | `/v1/usage/apps?from&to` | Uygulama kırılımını okur |
| GET | `/v1/limits` | Uygulama limitleri |
| POST | `/v1/limits` | Limit ekler/günceller (60 sn – 24 saat, zamanlama desteği) |
| DELETE | `/v1/limits?app=` | Limiti siler |
| GET | `/v1/focus?week` | Haftanın odak oturumları + özet |
| POST | `/v1/focus/start` | Oturum başlatır (`plannedSeconds`) |
| POST | `/v1/focus/complete` | Süreyi doğrular, XP'yi sunucuda yazar |
| POST | `/v1/focus/cancel` | Açık oturumu iptal eder (XP yok) |
| GET | `/v1/achievements` | Başarım kataloğu + ilerleme + açılma zamanı |
| GET | `/v1/challenges` | Katıldığın/oluşturduğun yarışmalar |
| POST | `/v1/challenges` | Yarışma oluşturur (≤ 90 gün, geçmiş bitiş reddedilir) |
| GET | `/v1/challenges/{id}` | Detay + puan tablosu (üye değilse özet) |
| POST | `/v1/challenges/{id}/join` | Katılır |
| POST | `/v1/challenges/{id}/leave` | Ayrılır (kurucu ayrılamaz) |
| GET | `/v1/apps/lookup?q&package` | Uygulama adı → gerçek ad + logo (D1'de 7 gün önbellek, Apple 429'unda 502 `catalog_unavailable`) |
| GET | `/v1/me/export` | Kullanıcının tüm verisi tek JSON'da |
| GET | `/v1/tasks` | Bu haftanın 5 görevi: ilerleme ve tamamlanma sunucudaki odak oturumları + hedef günlerinden |
| GET | `/v1/summary/weekly?week` | Haftalık özet (gün sayısı, hedef günleri, puan); cron kaydı varsa `sealedByCron: true` |
| GET | `/v1/push/status` | Push yapılandırması (anahtarlar gizli, yalnızca var/yok), son görülme ve son push zamanı |
| POST | `/v1/push/test` | Oturum sahibine test push'u gönderir; anahtar yoksa 503 |
| GET | `/v1/healthz` | Sağlık + D1 kontrolü |

Yanıtlar JSON'dur; hatalar `{ "error": "kod", "message": "açıklama" }` biçiminde
döner. Tüm korumalı uç noktalar `Authorization: Bearer <jwt>` ister.

## Push bildirimleri (OneSignal)

Sunucudan gönderilen bildirimler OneSignal REST API v2 ile çalışır. Anahtarlar
koda gömülmez, yalnızca Worker gizli değişkenlerinden okunur:

```bash
# OneSignal paneli → Settings → Keys & IDs
npx wrangler secret put ONESIGNAL_APP_ID --config workers/api/wrangler.toml
npx wrangler secret put ONESIGNAL_REST_API_KEY --config workers/api/wrangler.toml
```

Anahtar yoksa Worker **sessizce atlar**: `sendOneSignalPush` `{ ok: false, skipped: true }`
döner, yerel bildirimler etkilenmez. `GET /v1/push/status` hangi anahtarın eksik
olduğunu söyler (`appIdSet`, `restKeySet`).

### Geri çağırma işi

| Alan | Değer |
| --- | --- |
| Cron | `15 15 * * *` (18:15 İstanbul) + pazartesi haftalık özet `0 6 * * 1` |
| Hedef | Son 2 gündür görünmeyen, son 2 gündür push almamış kullanıcılar |
| "Son görülme" | `daily_usage.updated_at` (en yeni kayıt); hiç yoksa `users.created_at` |
| Sıklık sınırı | Kullanıcı başına 48 saatte bir (`push_log` tablosu, ilk çalışmada `CREATE TABLE IF NOT EXISTS` ile kurulur) |
| Gruplar | 2–3 gün `short`, 4–6 gün `medium`, 7+ gün `long` — her gruba ayrı metin |
| Üst sınır | Tek çalışmada 500 kullanıcı |

Push gövdesi `data.route` taşır (`home`, `usage`, `goal`, `reports`,
`notifications`). İstemci bu değeri beyaz listeye karşı doğrular
(`src/features/notifications/targets.ts`); tanınmayan hedef yönlendirilmez.

### Yerel bildirim planı

Cihazda zamanlanan plan sunucudan bağımsızdır: haftanın 7 günü farklı metin,
"daha sık" modunda 1–7. günler + 10/14/21/30. gün ve 2/5/10/21. günlerde ikinci
hatırlatma (toplam 15 bildirim). Her bildirim hedef ekranını `data.route` ile
taşır, böylece dokunulduğunda doğrudan ilgili sayfa açılır.

## Kurulum

```bash
# 1) Cloudflare hesabına giriş (tarayıcı açar)
npx wrangler login
#    veya API token ile:
export CLOUDFLARE_API_TOKEN=...
export CLOUDFLARE_ACCOUNT_ID=...

# 2) D1 veritabanı oluştur
npx wrangler d1 create dijital-gardiyan
#    çıkan database_id değerini workers/api/wrangler.toml içine yaz

# 3) Şemayı uygula
npx wrangler d1 migrations apply DB --config workers/api/wrangler.toml --remote

# 4) Jeton imzalama anahtarını secret olarak ekle (32+ karakter)
openssl rand -hex 32 | npx wrangler secret put AUTH_SECRET --config workers/api/wrangler.toml

# 5) Yayınla
npx wrangler deploy --config workers/api/wrangler.toml

# 6) İstemciye adresi ver
echo "EXPO_PUBLIC_API_URL=https://dijital-gardiyan-api.<hesap>.workers.dev" >> .env
```

### Token ile (tarayıcı açmadan)

`CLOUDFLARE_API_TOKEN` bir hesap API token'ıdır (Account → Workers Scripts:Edit,
D1:Edit, Account Settings:Read izinleriyle). Token ortamda varsa:

```bash
CLOUDFLARE_API_TOKEN=... ./scripts/cf-deploy.sh <ACCOUNT_ID>
```

Bu betik D1'i bulur/oluşturur, şemayı uygular, Worker'ı paketleyip yükler ve
`AUTH_SECRET` üretip secret olarak yazar. `ACCOUNT_ID` Cloudflare panosunda
sağ üstteki hesap menüsünde görünür.

Yerel geliştirme (hesap gerekmez):

```bash
cp workers/api/.dev.vars.example workers/api/.dev.vars   # AUTH_SECRET yaz
npm run api:migrate      # yerel D1 şeması
npm run api:dev          # http://127.0.0.1:8787
```

## Güvenlik notları (dürüst)

- `wrangler.toml` içindeki `ALLOWED_ORIGINS = "*"` yalnızca geliştirme içindir.
  Yayında `https://uygulama-adresi` ile değiştirilmelidir.
- Parola PBKDF2-SHA256 ile 100.000 turda türetilir. Bu işlem CPU yoğundur;
  Cloudflare'in ücretsiz planındaki 10 ms CPU sınırını aşabilir. Bu yüzden
  üretimde Workers Paid planı ya da `PBKDF2_ITERATIONS` değerinin düşürülmesi
  gerekir (düşürmek güvenliği azaltır).
- JWT 30 gün geçerlidir ve `sessions` tablosundan iptal edilebilir; parola
  değişikliği `token_version` ile tüm jetonları geçersiz kılar (bu akış henüz
  arayüzde yok).
- E-posta doğrulama ve parola sıfırlama **yok**; e-posta gönderimi için ayrı bir
  servis (Resend vb.) bağlanması gerekir.
- Hız sınırlama Worker'ın içinde: IP + uç sınıfı başına D1 sayaçları
  (`rate_limits` tablosu, sabit pencere). Aşıldığında `429` + `retry-after`
  ve `x-ratelimit-remaining: 0` döner. D1'e yazılamazsa istek engellenmez
  (fail-open) ve durum loglanır.

| Sınıf | Kapsam | Sınır |
| --- | --- | --- |
| `login` | `POST /v1/auth/login` | 10 / 60 sn |
| `auth` | kayıt, çıkış, diğer kimlik uçları | 30 / 60 sn |
| `catalog` | `/v1/apps/lookup` | 30 / 60 sn |
| `write` | POST/DELETE uçları | 120 / 60 sn |
| `read` | GET uçları | 300 / 60 sn |

- **Cron:** `[triggers] crons = ["0 6 * * 1"]` (pazartesi 06:00 UTC / 09:00
  İstanbul). Her çalışmada geçen haftanın özeti `weekly_summaries` tablosuna
  yazılır, en az 5 gün ölçüm ve 5 gün hedef tutan kullanıcıya 60 XP verilir
  (`xp_ledger` benzersiz indeksi tekrarı engeller).
- Odak dakikası artık **sunucuda doğrulanıyor**: oturum bitişinde bildirilen süre,
  oturumun başlangıcından bu yana geçen gerçek zamandan (120 sn saat payı dışında)
  uzun olamaz; XP dakika başına 1'dir ve oturum başına bir kez yazılır.
- Görevler artık doğrulanabilir: 5 kural (25 dk odak, 120 dk haftalık odak,
  tek oturumda 45 dk, 3 hedef günü, ölçülen tüm günler hedefte) sunucudaki
  tamamlanmış oturumlar ve hedef günlerinden değerlendirilir
  (`workers/api/src/lib/tasks.ts`). İstemci görev sayısı göndermez;
  `challenge_participants.completed_tasks` sütunu bu yüzden kaldırıldı
  (migration `0006`).

## Yayın ortamı

| | |
| --- | --- |
| Adres | `https://dijital-gardiyan-api.dijital-gardiyan.workers.dev` |
| Worker | `dijital-gardiyan-api` |
| D1 (Worker bağı) | `f481f41a-d6d5-4dee-a3df-fd5efadfd404` |
| Sağlık | `GET /healthz` → `{"ok":true,"db":"ok"}` |

`workers/api/wrangler.toml` içindeki D1 kimliği gerçek veritabanına bağlıdır;
`npm run api:deploy` doğrudan bu hesaba yayın yapar.

Canlı ortamda uçtan uca duman testi:

```bash
python3 scripts/live-smoke.py            # API_BASE ile başka adres de verilebilir
```

Betik 64 kontrol çalıştırır ve oluşturduğu test hesaplarını sonunda siler.

## Doğrulananlar

**Yayında (`scripts/live-smoke.py`, 64/64 geçti):**

- `healthz` 200 ve D1 bağlı
- kayıt, çift kayıt 409, hatalı giriş 401, jetonsuz istek 401, `/v1/me`
- kullanım yazma: gelecek tarih, 120 günden eski gün, 24 saatten uzun gün ve
  bozuk tarih reddedildi; geçerli üç gün yazıldı; aynı gün upsert hatasız
- XP: ilk talep > 0, ikinci talep 0; `GET /v1/xp` toplamı eşleşti
- arkadaş arama, istek, çift istek 409, gelen istek, kabul
- sıralama iki kullanıcıyı listeledi, doğrulanmayan bileşen notu yanıtta
- yetki kaydı, bilinmeyen yol 404, CORS ön kontrolü
- ayarlar: varsayılan 200, hedef güncelleme profilde göründü, geçersiz hedef/tema 400
- uygulama kullanımı: iki uygulama yazıldı, gün toplamını aşan veri ve gelecek gün reddedildi, kırılım okundu
- limitler: kaydetme, listeleme (zamanlama korundu), geçersiz limit 400, silme ve tekrar silmede 404
- odak: oturum başladı, erken kapanış reddedildi (`duration_exceeds_elapsed`), kısa oturum tamamlandı, aynı oturum ikinci kez 409, bilinmeyen oturum 404, haftalık özet
- başarımlar: 6 kalem katalog ve kilit alanı
- yarışmalar: oluşturma, geçersiz tarih 400, katılma, iki kişilik puan tablosu, listede görünme, kurucu ayrılamaz 409, katılımcı ayrılması
- katalog: jetonsuz arama 401, aramada eşleşme ad + mzstatic logo döndürdü (Apple 429 verirse 502 `catalog_unavailable` — istemci bu durumda cihazdan arıyor)
- arkadaşlar: liste 200, jetonsuz 401, arkadaş olmayanı silme 404, arkadaşı silme `deleted: 1`, sonrasında liste boş
- veri dışa aktarma: `GET /v1/me/export` 200 ve `exportedAt, account, dailyUsage, appUsage, limits, focusSessions, xpLedger, achievements` alanları
- çıkış sonrası 401, hesap silme sonrası 401 ve silinen hesapla giriş 401

- haftalık özet: jetonsuz 401, geçersiz `week` 400, gerçek kullanım sonrası
  `daysTracked/daysGoalMet/score` döndü (`improved` önceki haftayla karşılaştı)
- hız sınırlama: 30 paralel giriş denemesinin ardından `429` + `retry-after`
  görüldü, pencere dolunca istekler yeniden geçti
- görevler: jetonsuz 401, 5 görev kataloğu, sunucu metrikleri (odak dakikası,
  en uzun oturum, hedef günleri, ölçülen günler) döndü
- sıralama notu artık "görev 0 sayılır" demiyor; görev bileşeni sunucudan geliyor

**Yerelde (`wrangler dev --local`, gerçek D1):** aynı akışlar ilk geliştirmede
tek tek denendi; 106 birim testi (`npm test`) ve `tsc --noEmit` temiz.

Doğrulanmayanlar: e-posta gönderimi, mağaza derlemeleri, özel alan adı
(`ALLOWED_ORIGINS` hâlâ `*`), cron görevinin zamanlanmış ilk çalışması
(uç nokta ve iş mantığı canlı doğrulandı; takvim tetiklemesi pazartesi).

Uygulama kataloğu (`GET /v1/apps/lookup`) Apple'ın herkese açık iTunes Search
API'sini kullanır. Cloudflare'in paylaşılan çıkış IP'leri Apple tarafından sık
sık 429 ile sınırlandığı için uç nokta yedek yol olarak durur: istemci aramayı
doğrudan cihazdan yapar (API CORS'a açık), buradaki D1 önbelleği (`app_catalog_cache`)
7 gün boyunca aynı sorguyu tekrar kullanır.

## Token kapsamı

Projeye verilen API token'ı artık **D1:Edit** iznini de taşıyor: migration 0002
canlı veritabanına uygulandı, `GET /accounts/{id}/d1/database` ve `d1 export`
çalışıyor. Token izinleri: Workers Scripts:Edit, D1:Edit, Account Settings:Read;
Account ID `fdeda0219ca725d589964f78c55bc48c`.

Token bir sohbet içinde paylaşıldığı için üretim öncesi **döndürülmesi** önerilir
(Cloudflare → My Profile → API Tokens → Roll). Yeni token `CLOUDFLARE_API_TOKEN`
ortam değişkeni olarak verilirse `scripts/cf-deploy.sh` hiçbir dosya değişikliği
gerektirmeden çalışır.
