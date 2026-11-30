# Supabase Kurulumu

Kod tarafındaki tüm Supabase entegrasyonları hazır. Uygulamanın gerçek veriyle
çalışması için iki şey gerekiyor: **proje anahtarları** ve **şemanın uygulanması**.

## 1. Ortam değişkenleri

Proje kökünde `.env` dosyası oluştur (Excel `.env.example` dosyasını kopyalayarak):

```
EXPO_PUBLIC_SUPABASE_URL=https://<proje-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon public key>
```

- Değerler Supabase panelinde **Project Settings → API** altında.
- `anon` anahtarı istemciye gömülmek üzere tasarlanmıştır, gizli değildir; yine de
  depoya commit edilmez (`.env` `.gitignore` içinde).
- `service_role` anahtarı **asla** `EXPO_PUBLIC_*` olarak yazılmaz.
- Değişkenler eklendikten sonra geliştirme sunucusu yeniden başlatılır
  (`npx expo start --dev-client`); Expo değerleri derleme anında okur.

Kontrol: uygulamayı aç, giriş ekranı artık "Supabase bağlı değil" demiyorsa anahtar
okunuyor demektir.

## 2. Şemayı uygulama

Dosyalar sırayla uygulanmalı (birbirine bağlılar):

| Sıra | Dosya | İçerik |
| --- | --- | --- |
| 1 | `supabase/migrations/0001_schema.sql` | 14 tablo |
| 2 | `supabase/migrations/0002_rls.sql` | Satır düzeyi güvenlik politikaları |
| 3 | `supabase/migrations/0003_functions.sql` | `has_entitlement`, `award_xp`, `complete_focus_session`, `claim_daily_goal`, `recalculate_challenge_points`, `refresh_user_tasks`, `delete_my_account` |
| 4 | `supabase/migrations/0004_leaderboard.sql` | `weekly_leaderboard`, `search_profiles` |

**Yol A — Panel (en kolay):** Supabase panosunda **SQL Editor → New query**, her
dosyanın içeriğini sırayla yapıştır ve çalıştır.

**Yol B — CLI:**

```bash
supabase link --project-ref <proje-ref>
supabase db push        # migrations/ klasörünü sırayla uygular
```

**Yol C — psql:**

```bash
psql "$DATABASE_URL" -f supabase/migrations/0001_schema.sql
# ... 0002, 0003, 0004
```

## 3. Kimlik doğrulama ayarları

- **Authentication → Providers → Email**: açık.
- Yeni projede e-posta onayı varsayılan olarak açıktır. Test sırasında hızlı
  ilerlemek için **Confirm email** kapatılabilir; kapatılırsa kayıt sonrası oturum
  doğrudan açılır. Üretimde açık bırakılmalı.
- **Authentication → URL Configuration → Site URL**: uygulamanın dönüş adresi
  (dev client için `dijitalgardiyan://`).
- Parola sıfırlama ekranı henüz yok; bu ayar tamamlandığında `resetPasswordForEmail`
  akışı eklenecek.

## 4. Doğrulama kontrol listesi

Şema uygulandıktan sonra sırayla denenir:

1. **Kayıt** → `profiles` tablosunda yeni satır oluşur (trigger).
2. **Giriş** → `useSession` durumu `signed_in` olur, profil ekranı sunucu XP'sini gösterir.
3. **Bulut yedekleme** (profil → "Bulut yedekleme") → `daily_usage` tablosuna satır düşer.
4. **Arkadaş ekle** (meydan okumalar → "Arkadaş ekle") → `friendships` satırı, `profiles.username` dolu olmalı.
5. **Sıralama** → `weekly_leaderboard` RPC'si hata vermez; veri yoksa boş liste döner.
6. **Premium** → `has_entitlement` `false` döner; premium ekranı "satın alma açık değil" der.

## 5. Bunlar bu ortamda doğrulanamadı

- Proje anahtarları bu çalışma ortamında yoktu (`.env` yok, ortam değişkeni yok,
  kimlik kasası boş, Supabase CLI oturumu yok). Bu yüzden yukarıdaki akışların
  hiçbiri canlı olarak test edilmedi.
- Native derlemeler (Kotlin/Swift köprüleri, ekran süresi ölçümü, kilitleme) bu
  ortamda alınamıyor; cihazda test edilmeleri gerekiyor.
