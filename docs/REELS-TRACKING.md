# Instagram Reels izleme ve limiti

Bu belge, Dijital Gardiyan'ın Instagram Reels tespit/izleme/limit sisteminin
mimarisini, veri modelini, izinlerini ve sınırlarını açıklar.

## Amaç ve kapsam

Sistem yalnızca Instagram Reels ekranındaki **ileri geçişleri** sayar; her
kaydırma hareketini ayrı bir Reels saymaz. Sayaç ve limit denetimi Android
tarafında çalışır; React Native kapalıyken de günlük veri ve zorunlu mola
uygulanır. Panel yalnızca okuma/ayar ve tanılama sağlar.

Kapsam dışı: mesaj, yorum, ekran metni, video içeriği veya ekran görüntüsü
toplamak. Instagram'ın özel API'leri, tersine mühendislik veya yetkisiz uç
noktalar kullanılmaz.

## Mimari

| Katman | Dosya | Görev |
| --- | --- | --- |
| Erişilebilirlik servisi | `GuardianAccessibilityService.kt` | Instagram ön plan bağlamı, yapısal gözlem, oturum ve limit tetikleme |
| Yapısal analiz | `reels/AccessibilityNodeAnalyzer.kt` | Görünüm kimliği, sınıf, kaydırılabilirlik ve seçili durum sinyalleri |
| Karar motoru | `reels/ReelsDetectionEngine.kt` | Güven skoru, indeks/jest geçişi, tekrar ve geri geçiş bastırma |
| Kalıcılık | `reels/ReelsDatabase.kt`, `reels/ReelsDao.kt` | Günlük toplam, oturumlar, teşhis kaydı |
| Limit | `reels/ReelsLimitEvaluator.kt` | Saf limit/uyarı/mola kararı |
| Native uygulama | `reels/LimitEnforcementService.kt` | Mola başlatma ve `BlockOverlayActivity` açma |
| Köprü | `ReelsTrackingModule.kt`, `src/features/reels/reelsModule.ts` | Ayarlar, özet, tanılama ve olaylar |
| Panel | `app/reels.tsx` | Mevcut tasarım sistemiyle durum/ayar ekranı |

`ReelsDetectionEngine` Android'e bağımlı değildir. `AccessibilityNodeAnalyzer`
yalnızca yapısal sinyal üretir; böylece ağaç değişse bile karar mantığı ayrı
tutulur.

## Tespit stratejisi

Hiçbir kural tek bir görünüm kimliğine veya metin etiketine bağlı değildir.
Analiz şu sinyalleri ağırlıklı olarak birleştirir:

- Reels/clips/view-pager/video/eylem düğümü ipuçları,
- kaydırılabilir sayfalayıcı ve seçili/odaklı çocuk indeksi,
- video yüzeyi ve eylem düğümü kümesi,
- modal, hikâye ve ana akış ipuçları (bastırma için).

Güven eşikleri `ReelsDetectionConfig` içinde tek yerde tanımlıdır:

- `enterConfidence`: Reels bağlamına giriş,
- `highConfidence`: indeks değişimini doğrudan sayma,
- `mediumConfidence`: iki gözlemle doğrulama,
- `exitConfidence`: iki ardışık düşük gözlemde bağlamdan çıkma,
- `observeThrottleMs`: ağaç tarama sıklığı (varsayılan 1.100 ms),
- `foregroundGraceMs`: uygulama açılışında yanlış sayımı önleme,
- `countMinGapMs`: aynı geçişin çok hızlı tekrarını engelleme,
- `sessionIdleMs`: kısa yorum/profil aralarında oturumu koruma.

Sayım kuralları:

1. Instagram ön planda değilse sayım yapılmaz.
2. Reels bağlamı güven eşiğini geçmeden geçiş sayılmaz.
3. Sayfa indeksi birincil sinyaldir; yalnızca ileri indeks değişimi sayılır.
4. İndeks yoksa yüksek güvenli jest yedeği kullanılır; her kaydırma sayılmaz.
5. Aynı indeks, geri geçiş, modal/hikâye ve bayat gözlem bastırılır.
6. İlk indeks yalnızca başlangıç noktasıdır; uygulamaya giriş sayılmaz.

Erişilebilirlik olayları her video geçişini garanti etmez. Bu nedenle sistem
"yüzde yüz doğru" iddiasında değildir; cihaz/Instagram sürümüne göre eksik veya
nadir yanlış sayım olabilir. Paneldeki tanılama alanı hangi sinyalin kullanıldığını
gösterir.

## Veri ve gizlilik

Cihaz içi SQLite veritabanı: `dijital_gardiyan_reels.db`.

- `reels_daily_stats`: tarih anahtarı, toplam Reels, Instagram/Reels süresi,
  oturum sayısı, oluşturma/güncelleme zamanı.
- `reels_sessions`: tarih, başlangıç/bitiş, Reels sayısı, süre.
- `reels_detection_log`: yalnızca olay türü, güven skoru ve sonuç; içerik yok.
  En fazla 500 satır tutulur.

Günlük satırlar geçmişi korur. Gece yarısı yalnızca yeni günün satırı açılır;
dünün/haftanın/ayın verisi silinmez. "Bugünü sıfırla" yalnızca bugünün satırını
ve oturumlarını temizler; diğer günlere dokunmaz.

Ayarlar `dijital_gardiyan_reels_v1` SharedPreferences alanında tutulur. Parola
ve hassas kimlik bilgisi burada saklanmaz. Erişilebilirlik servisi metin,
contentDescription, mesaj veya video içeriği okumaz/saklamaz.

## İzinler

Yeni bir Android izni eklenmedi. Mevcut izinler kullanılır:

- **Erişilebilirlik**: ön plan paketi ve yapısal Reels sinyalleri. Kullanıcı
  sistem ayarından açıkça etkinleştirir; uygulama izni atlatmaz.
- **Kullanım erişimi**: mevcut ekran süresi/uygulama kullanım özellikleri.
- **Bildirim**: yaklaşma uyarısı; reddedilirse zorunlu mola yine çalışır.
- **Ön plan servisi/pil**: mevcut canlılık altyapısı.
- **Özel overlay izni gerekmez**: kilit, erişilebilirlik servisinin açtığı
  tam ekran `BlockOverlayActivity` ile gösterilir.

Erişilebilirlik servisi Instagram'ı doğrudan devre dışı bırakamaz; kilit ekranı
ve ana ekran yönlendirmesiyle mola uygulanır. Acil arama/system UI gibi
paketlere dokunulmaz.

## Limit ve mola politikası

Ayarlar:

- `trackingEnabled`: varsayılan açık.
- `enforcementEnabled`: varsayılan kapalı; kullanıcı açıkça açar.
- `dailyLimit`: varsayılan 30; `0` limiti kapatır (yalnızca izleme).
- `breakMinutes`: varsayılan 5.
- `warningThresholdPercent`: varsayılan 80.
- `weekdayLimits`: ISO gün bazında farklı limit (isteğe bağlı).

Akış:

1. Limit dolunca native tarafta mola başlatılır.
2. Instagram ön plandaysa tam ekran mola gösterilir; PIN ile atlanamaz.
3. Mola bitince o gün için erişim serbest bırakılır; geçmiş korunur.
4. Ertesi gün limit yeniden uygulanır.
5. Uygulama kapalıyken/React Native çalışmıyorken de karar native taraftadır.

## Tanılama ve test

Panelde:

- bugünkü sayı, limit/kalan, durum rozeti,
- haftalık/aylık toplam, bugünkü oturumlar,
- servis durumu, güven skoru, sayfalayıcı indeksi ve gözlem yaşı,
- son tespit kayıtları (içerik yok).

Önerilen cihaz testi:

1. Erişilebilirlik servisini aç; panelde `serviceRunning` doğrula.
2. Instagram'ı aç, Reels sekmesine geç; ilk geçişin sayılmadığını doğrula.
3. Tek tek ileri kaydır; her tam geçişte sayının bir arttığını gözle.
4. Yorum açıp kapat; aynı Reels'e dönüşte sayının artmadığını doğrula.
5. Geri kaydır; sayının azalmadığını/artmadığını doğrula.
6. Uygulamadan çıkıp dön; geçmiş sayının korunduğunu doğrula.
7. Test limitini düşür ve zorunlu molayı doğrula.
8. Mola sonrası aynı gün erişimin serbest kaldığını, ertesi gün limitin
   yeniden uygulandığını doğrula.

Bu belgedeki davranışlar kod ve derleme ile doğrulanır; gerçek cihaz/Instagram
sürümü testi yapılmadan "her geçiş yüzde yüz yakalanır" denemez.
