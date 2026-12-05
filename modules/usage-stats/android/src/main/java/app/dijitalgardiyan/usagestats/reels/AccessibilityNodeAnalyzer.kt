package app.dijitalgardiyan.usagestats.reels

import android.graphics.Rect
import android.view.accessibility.AccessibilityNodeInfo

/**
 * Reels ekranını yalnızca yapısal erişilebilirlik sinyallerinden çıkarır.
 *
 * Gizlilik: düğüm metni, içerik açıklaması, mesaj veya video içeriği okunmaz ve
 * saklanmaz. Yalnızca görünüm kimliği (`viewIdResourceName`), sınıf adı,
 * kaydırılabilirlik, seçili/odaklı olma durumu ve koleksiyon sırası kullanılır.
 * Ekran boyutu yalnızca "tam ekran sayfalayıcı" sinyali için okunur; hiçbir metin
 * veya ekran görüntüsü saklanmaz.
 *
 * Instagram görünüm kimlikleri sürümden sürüme değişebilir. Bu yüzden tek bir
 * kimliğe bağlı kalınmaz; "clips/reel" ipuçları, sayfalayıcı, video yüzeyi ve
 * eylem düğmeleri ağırlıklı olarak birleştirilir. Kimlikler kaybolursa
 * sayfalayıcı + video + eylem kümesi yedeği devreye girer.
 */
class AccessibilityNodeAnalyzer(
  private val config: ReelsDetectionConfig = ReelsDetectionConfig(),
) {

  fun analyze(
    root: AccessibilityNodeInfo?,
    screenHeightPx: Int = 0,
  ): ReelsDetectionEngine.ScreenSignals {
    if (root == null) {
      return ReelsDetectionEngine.ScreenSignals(confidence = 0.0)
    }

    val rootBounds = Rect()
    runCatching { root.getBoundsInScreen(rootBounds) }
    val effectiveHeight = screenHeightPx.takeIf { it > 0 } ?: rootBounds.height()

    var reelsHints = 0
    var actionHints = 0
    var hasVideo = false
    var hasPager = false
    var pagerIndex: Int? = null
    var pagerCount = 0
    var modal = false
    var storyHint = false
    var feedHint = false
    var fullScreenPager = false
    var pagerChildCount = 0
    var verticalPager = false
    var horizontalPager = false
    var scanned = 0

    val queue = ArrayDeque<Pair<AccessibilityNodeInfo, Int>>()
    queue.add(root to 0)

    while (queue.isNotEmpty() && scanned < config.maxScanNodes) {
      val (node, depth) = queue.removeFirst()
      scanned++

      val id = runCatching { node.viewIdResourceName }.getOrNull().orEmpty().lowercase()
      val cls = runCatching { node.className }.getOrNull()?.toString().orEmpty().lowercase()
      val structural = "$id $cls"

      if (id.isNotEmpty() && config.modalHints.any { id.contains(it) }) {
        modal = true
      }
      if (cls.contains("dialog") || cls.contains("bottomsheet") || cls.contains("bottom_sheet")) {
        modal = true
      }

      // Alt gezinme çubuğundaki "Reels" sekmesi, ana akıştayken de görünür.
      // Sekme/ikon ipuçlarını içerik sinyali saymayız.
      val navigationLike = id.contains("tab") || id.contains("nav") || id.contains("icon")
      if (!navigationLike && config.reelsHints.any { id.contains(it) }) {
        reelsHints++
      }

      if (config.actionHints.any { id.contains(it) }) actionHints++
      if (config.videoHints.any { structural.contains(it) }) hasVideo = true
      if (id.contains("story") || cls.contains("story")) storyHint = true
      if (config.feedHints.any { id.contains(it) } || id.contains("feed_timeline")) feedHint = true

      // ViewPager2/RecyclerView bazen tek görünür çocukla, bazen hiç çocuk
      // göstermeden gelir. Eski kod 2..40 aralığını istediği için Reels
      // sayfalayıcısını tamamen kaçırıyordu; tam ekran kabı çocuk sayısından
      // bağımsız olarak değerlendiriyoruz.
      if (node.isScrollable) {
        val bounds = Rect()
        runCatching { node.getBoundsInScreen(bounds) }
        val coversHeight = effectiveHeight > 0 && bounds.height() >= effectiveHeight * 0.65
        val coversWidth = rootBounds.width() <= 0 || bounds.width() >= rootBounds.width() * 0.82
        val childCountExposed = node.childCount in 1..40

        if (childCountExposed) {
          hasPager = true
          pagerCount = maxOf(pagerCount, node.childCount)
        }

        if (coversHeight && coversWidth) {
          fullScreenPager = true
          if (childCountExposed) {
            pagerChildCount = if (pagerChildCount == 0) node.childCount else minOf(pagerChildCount, node.childCount)
          }
        }

        // Koleksiyon bilgisi varsa yönü de yapısal olarak öğren. Reels dikey,
        // hikâyeler yatay akar; bu ayrım yatay jestlerin sayılmasını engeller.
        val collection = runCatching { node.collectionInfo }.getOrNull()
        if (collection != null) {
          val rows = runCatching { collection.rowCount }.getOrDefault(0)
          val cols = runCatching { collection.columnCount }.getOrDefault(0)
          if (rows > 1 && cols <= 1) verticalPager = true
          if (cols > 1 && rows <= 1) horizontalPager = true
        }

        if (childCountExposed && pagerIndex == null) {
          for (i in 0 until node.childCount) {
            val child = runCatching { node.getChild(i) }.getOrNull() ?: continue
            if (child.isSelected || child.isAccessibilityFocused) {
              pagerIndex = i
              break
            }
            // ViewPager2 genelde seçili çocuğu işaretlemez; RecyclerView
            // koleksiyon satırı indeksi daha güvenilir bir yedek sağlar.
            val item = runCatching { child.collectionItemInfo }.getOrNull()
            val row = runCatching { item?.rowIndex ?: -1 }.getOrDefault(-1)
            if (row >= 0) {
              pagerIndex = row
              break
            }
          }
        }
      }

      if (depth < config.maxScanDepth) {
        for (i in 0 until node.childCount) {
          val child = runCatching { node.getChild(i) }.getOrNull() ?: continue
          queue.add(child to depth + 1)
        }
      }
    }

    val strongReelsHint = reelsHints > 0
    val story = storyHint && !strongReelsHint

    var score = 0.0
    if (strongReelsHint) {
      score += 0.45
      if (reelsHints >= 2) score += 0.08
      if (reelsHints >= 4) score += 0.05
    }
    // Görünüm kimlikleri yoksa bile tam ekran sayfalayıcı + video, Reels'in
    // en belirgin yapısal birleşimidir. Akışta sayfalayıcı genelde ekranı
    // kaplamaz ve aynı anda çok sayıda çocuk tutar.
    if (fullScreenPager) {
      score += 0.34
      if (pagerChildCount in 1..4) score += 0.10
      // Bazı sürümler sayfalayıcının çocuklarını erişilebilirlik ağacına hiç
      // koymaz. Tam ekran video varsa bu boşluğu yapısal olarak kapat.
      else if (hasVideo) score += 0.10
      if (hasVideo && pagerChildCount in 1..4) score += 0.08
      if (verticalPager) score += 0.08
    }
    if (pagerIndex != null) score += 0.18
    if (hasPager) score += 0.04
    if (hasVideo) score += 0.12
    if (actionHints >= 2) score += 0.12 else if (actionHints == 1) score += 0.05

    // Görünüm kimlikleri değiştiğinde yedek: tam ekran sayfalayıcı + video +
    // en az iki eylem düğmesi. Bu kombinasyon ana akışta tipik değildir.
    if (!strongReelsHint && pagerIndex != null && hasVideo && actionHints >= 2 && !feedHint) {
      score += 0.30
    }

    if (feedHint && !strongReelsHint) score -= 0.12
    if (story) score -= 0.45
    if (modal) score -= 0.35
    // Koleksiyon yönü yatay diyorsa ve Reels ipucu yoksa hikâye/keşfet
    // sayılmasın. Yön bilgisi yoksa bu ceza uygulanmaz.
    if (horizontalPager && !strongReelsHint) score -= 0.25

    val confidence = score.coerceIn(0.0, 1.0)
    return ReelsDetectionEngine.ScreenSignals(
      confidence = confidence,
      pagerIndex = pagerIndex,
      pagerCount = pagerCount,
      hasVideo = hasVideo,
      hasActions = actionHints >= 2,
      modal = modal,
      story = story,
      feed = feedHint,
      reelsHints = reelsHints,
      scannedNodes = scanned,
      fullScreenPager = fullScreenPager,
      pagerChildCount = pagerChildCount,
      verticalPager = verticalPager,
      horizontalPager = horizontalPager,
    )
  }
}
