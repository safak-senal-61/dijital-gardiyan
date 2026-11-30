# Yol Haritası ve Özellik Durumu

Bu dosya, hangi özelliğin gerçekten çalıştığını, hangisinin kısmi olduğunu ve
hangisinin henüz başlamadığını açıkça gösterir. Her satır ilgili GitHub issue'suna
bağlanır; durum etiketleri depoda `durum: tamamlandi`, `durum: kismi`,
`durum: bekliyor` olarak tanımlıdır.

> Kural: Çalışmayan bir özellik arayüzde tamamlanmış gibi gösterilmez. Platform
> kısıtlamaları (özellikle iOS Screen Time) ürün metinlerinde açıkça yazılır.

## Tamamlandı

| Özellik | Nerede | Issue |
| --- | --- | --- |
| El çizimi tasarım sistemi + zorunlu 14 bileşen | `src/design-system/`, `src/components/hand-drawn/` | [#1](https://github.com/safak-senal-61/dijital-gardiyan/issues/1) |
| Görsel hattı: 11 SVG illüstrasyon, 6 karalama, doku, 3 AI sahne | `scripts/make-art.mjs`, `src/assets/` | [#2](https://github.com/safak-senal-61/dijital-gardiyan/issues/2) |
| El yazısı fontlar (web'de gömülü, CSP güvenli) | `src/design-system/fonts.ts`, `scripts/postexport.mjs` | [#3](https://github.com/safak-senal-61/dijital-gardiyan/issues/3) |
| TR/EN i18n, kâğıt teması | `src/i18n/` | [#4](https://github.com/safak-senal-61/dijital-gardiyan/issues/4) |
| Erişilebilirlik ve 44 pt dokunma hedefleri | tüm bileşenler | [#13](https://github.com/safak-senal-61/dijital-gardiyan/issues/13) |

## Kısmi (kod var, uçtan uca doğrulanmadı)

| Özellik | Eksik olan | Issue |
| --- | --- | --- |
| Supabase kimlik doğrulama | Gerçek proje bağlantısı, e-posta doğrulama, parola sıfırlama | [#5](https://github.com/safak-senal-61/dijital-gardiyan/issues/5) |
| Ekran süresi ölçümü | Cihazda derleme, Android arka plan servisi, iOS veri sınırı | [#6](https://github.com/safak-senal-61/dijital-gardiyan/issues/6) |
| Raporlar | CSV hazır; PDF dışa aktarma ve gerçek veriyle içgörü eksik | [#11](https://github.com/safak-senal-61/dijital-gardiyan/issues/11) |
| Sıralama / yarışma | Sunucu fonksiyonu (`weekly_leaderboard`) ve arayüz hazır; canlı veri için Supabase bağlantısı ve arkadaşlık verisi gerekli | [#9](https://github.com/safak-senal-61/dijital-gardiyan/issues/9) |
| Test altyapısı | 17 birim testi var; bileşen testleri, GitHub Actions, E2E eksik | [#12](https://github.com/safak-senal-61/dijital-gardiyan/issues/12) |

## Bekliyor (henüz yok)

| Özellik | Not | Issue |
| --- | --- | --- |
| Uygulama kilitleme | Android AccessibilityService, iOS ManagedSettings; engel aktif değilse oturum başarılı sayılmaz | [#7](https://github.com/safak-senal-61/dijital-gardiyan/issues/7) |
| XP ve seviye | Yalnızca sunucu hesaplar (`award_xp`), istemci değer gönderemez | [#8](https://github.com/safak-senal-61/dijital-gardiyan/issues/8) |
| Premium | StoreKit 2 / Play Billing + sunucu tarafı abonelik kaydı | [#10](https://github.com/safak-senal-61/dijital-gardiyan/issues/10) |

## Sıradaki adım önerisi

0. **Tasarım onarımı** — kart gölgesi artık kartın kendi eğri konturunu izliyor (dikdörtgen gölge köşelerde taşımıyor), raporlardaki üçlü istatistik satırı dikey listeye çevrildi, grafik etiketleri kırpılmıyor, alt sekme çubuğu raporlar ekranında da görünüyor.
1. **#7 kilitleme** — ürünün asıl vaadi; Android'de AccessibilityService ile başlanabilir.
2. **#8 XP** — kilitleme tamamlanınca sunucu doğrulaması anlamlı olur.
3. **#5 Supabase** — XP, sıralama ve premium'un ön koşulu.
4. **#6 gerçek cihaz ölçümü** — demo veriden çıkmak için.

Her aşamada `npx tsc --noEmit`, `npm test` ve `npm run export:web` çalıştırılır;
hata çözülmeden sonraki adıma geçilmez.
