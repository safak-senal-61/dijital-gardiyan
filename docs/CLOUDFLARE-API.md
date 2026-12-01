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
| GET | `/v1/entitlement` | Premium yetkisi (sunucu kaydından) |

Yanıtlar JSON'dur; hatalar `{ "error": "kod", "message": "açıklama" }` biçiminde
döner. Tüm korumalı uç noktalar `Authorization: Bearer <jwt>` ister.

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
- Hız sınırlama (rate limit) henüz yok; Cloudflare Rate Limiting kuralları
  panodan eklenmeli.
- Odak dakikası ve görev tamamlama istemciden doğrulanamadığı için sıralama
  puanında 0 sayılır. Kilitleme/odak doğrulaması yapıldığında bu bileşenler
  sunucuda hesaplanacak.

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

Betik 34 kontrol çalıştırır ve oluşturduğu test hesaplarını sonunda siler.

## Doğrulananlar

**Yayında (`scripts/live-smoke.py`, 34/34 geçti):**

- `healthz` 200 ve D1 bağlı
- kayıt, çift kayıt 409, hatalı giriş 401, jetonsuz istek 401, `/v1/me`
- kullanım yazma: gelecek tarih, 120 günden eski gün, 24 saatten uzun gün ve
  bozuk tarih reddedildi; geçerli üç gün yazıldı; aynı gün upsert hatasız
- XP: ilk talep > 0, ikinci talep 0; `GET /v1/xp` toplamı eşleşti
- arkadaş arama, istek, çift istek 409, gelen istek, kabul
- sıralama iki kullanıcıyı listeledi, doğrulanmayan bileşen notu yanıtta
- yetki kaydı, bilinmeyen yol 404, CORS ön kontrolü
- çıkış sonrası 401, hesap silme sonrası 401 ve silinen hesapla giriş 401

**Yerelde (`wrangler dev --local`, gerçek D1):** aynı akışlar ilk geliştirmede
tek tek denendi; 35 birim testi (`npm test`) ve `tsc --noEmit` temiz.

Doğrulanmayanlar: e-posta gönderimi, hız sınırlama, mağaza derlemeleri,
özel alan adı (`ALLOWED_ORIGINS` hâlâ `*`).

## Token kapsamı uyarısı

Projeye verilen API token'ı **D1 izni taşımıyor**: `GET /accounts/{id}/d1/database`
401 döndürüyor. Şema zaten uygulanmış olduğu için yayındaki API çalışıyor, ancak
yeni migration, `d1 export` yedeği veya veritabanı oluşturma için token'a
`D1:Edit` (ve okuma için `D1:Read`) eklenmelidir. Workers ve hesap ayarları
izinleri mevcut.
