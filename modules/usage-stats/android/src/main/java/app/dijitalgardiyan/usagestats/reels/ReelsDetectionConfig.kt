package app.dijitalgardiyan.usagestats.reels

/**
 * Instagram arayüzü sık değiştiği için tespit kuralları tek yerde ve ağırlıklı
 * olarak tutulur. Hiçbir kural tek bir düğüm kimliğine veya metne bağlı değildir;
 * yalnızca görünüm kimliği, sınıf adı, kaydırılabilirlik ve seçili durum gibi
 * yapısal sinyaller kullanılır.
 */
data class ReelsDetectionConfig(
  val instagramPackage: String = "com.instagram.android",
  /** Reels olduğunu düşünmeye başlamak için gereken en düşük skor. */
  val enterConfidence: Double = 0.62,
  /** Bu skorun altında iki ardışık gözlemde Reels bağlamı bırakılır. */
  val exitConfidence: Double = 0.42,
  /** Yüksek güven: otomatik sayım. */
  val highConfidence: Double = 0.72,
  /** İndeks yokken yalnızca dikey tam ekran jest yedeği için gereken skor. */
  val gestureFallbackConfidence: Double = 0.64,
  /** Orta güven: tek başına sayılmaz, ikinci gözlemle doğrulanır. */
  val mediumConfidence: Double = 0.52,
  val countMinGapMs: Long = 320L,
  val indexConfirmWindowMs: Long = 2_600L,
  val gestureIdleMs: Long = 240L,
  val gestureToIndexMaxAgeMs: Long = 1_500L,
  /** İndeks bu kadar gözlem boyunca değişmezse yalnızca jest yedeğine izin ver. */
  val indexStaticObservations: Int = 2,
  /** Jest yedeğinden sonra indeks değişiminin ikinci kez sayılmasını önleyen pencere. */
  val indexDoubleCountGuardMs: Long = 900L,
  val observeThrottleMs: Long = 1_100L,
  /** Kaydırma bittikten sonra yeni ağacı okumak için kısa gecikme. */
  val scrollObserveDelayMs: Long = 140L,
  val foregroundGraceMs: Long = 900L,
  val sessionIdleMs: Long = 90_000L,
  val maxScanNodes: Int = 260,
  val maxScanDepth: Int = 12,
  val reelsHints: List<String> = listOf("reel", "clips", "clip", "reels"),
  val pagerHints: List<String> = listOf("pager", "viewpager", "recycler", "pageable"),
  val videoHints: List<String> = listOf("video", "texture", "surface", "player", "media"),
  val actionHints: List<String> = listOf("like", "comment", "save", "share", "audio", "more"),
  val modalHints: List<String> = listOf("bottomsheet", "bottom_sheet", "dialog", "modal", "comment_sheet"),
  val storyHints: List<String> = listOf("story", "stories"),
  val feedHints: List<String> = listOf("feed_timeline", "feedlist", "feed_list"),
)
