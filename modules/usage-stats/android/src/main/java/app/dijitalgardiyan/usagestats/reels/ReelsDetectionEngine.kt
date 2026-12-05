package app.dijitalgardiyan.usagestats.reels

import kotlin.math.abs

/**
 * Instagram Reels geçişlerini çok sinyalli ve güven skorlu olarak tespit eder.
 *
 * Bu sınıf Android'e bağımlı değildir; erişilebilirlik ağacını okuyan
 * `AccessibilityNodeAnalyzer` yalnızca yapısal sinyaller üretir. Böylece sayaç
 * mantığı cihaz/emülatör olmadan da birim testine tabi tutulabilir.
 *
 * Sayım kuralları:
 *  - Önce Instagram'ın gerçekten ön planda olduğu doğrulanır.
 *  - Reels bağlamı yüksek güvenle doğrulanmadan hiçbir şey sayılmaz.
 *  - Sayfa indeksi değişimi birincil sinyaldir; yalnızca ileri geçişler sayılır.
 *  - İndeks yoksa (Instagram görünüm kimliklerini değiştirdiyse) yüksek güvenli
 *    jest yedeği kullanılır; orta güven tek başına sayılmaz.
 *  - Aynı indeks, aynı jest ve çok hızlı tekrarlar tekrar sayılmaz.
 */
class ReelsDetectionEngine(
  private val config: ReelsDetectionConfig = ReelsDetectionConfig(),
) {

  data class ScreenSignals(
    val confidence: Double = 0.0,
    val pagerIndex: Int? = null,
    val pagerCount: Int = 0,
    val hasVideo: Boolean = false,
    val hasActions: Boolean = false,
    val modal: Boolean = false,
    val story: Boolean = false,
    val feed: Boolean = false,
    val reelsHints: Int = 0,
    val scannedNodes: Int = 0,
    /** Tam ekranı kaplayan sayfalayıcı/liste: Reels ile akışı ayıran güçlü yapısal iz. */
    val fullScreenPager: Boolean = false,
    /** Tam ekran sayfalayıcının aynı anda tuttuğu çocuk sayısı (Reels'te genelde 1-3). */
    val pagerChildCount: Int = 0,
    /** Koleksiyon bilgisi varsa dikey sayfalayıcı işareti. */
    val verticalPager: Boolean = false,
    val horizontalPager: Boolean = false,
  )

  data class Outcome(
    val counted: Boolean = false,
    val confidence: Double = 0.0,
    val reason: String = "",
    val inReels: Boolean = false,
    val screenConfidence: Double = 0.0,
    val pagerIndex: Int? = null,
  )

  data class Diagnostics(
    val packageName: String? = null,
    val inReels: Boolean = false,
    val screenConfidence: Double = 0.0,
    val pagerIndex: Int? = null,
    val state: String = "idle",
    val lastReason: String = "",
    val lastObservationAtMs: Long = 0L,
    val lastCountAtMs: Long = 0L,
    val lastCountedIndex: Int = -1,
    val pendingIndex: Int? = null,
    val foregroundSinceMs: Long = 0L,
    val enteredReelsAtMs: Long = 0L,
    val observationAgeMs: Long = -1L,
  )

  private var packageName: String? = null
  private var foregroundSinceMs = 0L
  private var enteredReelsAtMs = 0L
  private var inReels = false
  private var screenConfidence = 0.0
  private var lowConfidenceStreak = 0
  private var lastObservationAtMs = 0L
  private var lastPagerIndex: Int? = null
  private var indexStaticStreak = 0
  private var indexSuppressUntilMs = 0L
  private var lastCountedIndex = -1
  private var lastCountAtMs = 0L
  private var lastReason = ""
  private var lastState = "idle"

  private var gestureMovePx = 0.0
  private var gestureCounted = false
  private var gestureVerticalPx = 0.0
  private var lastScrollAtMs = 0L

  private var pendingIndex: Int? = null
  private var pendingAtMs = 0L
  private var pendingConfidence = 0.0

  fun onForeground(pkg: String?, nowMs: Long): Outcome {
    if (pkg != config.instagramPackage) {
      reset()
      return outcome("not_instagram")
    }
    if (packageName != pkg) {
      resetInternal()
      packageName = pkg
      foregroundSinceMs = nowMs
      lastObservationAtMs = nowMs
      lastState = "foreground"
    }
    return outcome("foreground")
  }

  fun onBackground(pkg: String? = null): Outcome {
    if (pkg == null || pkg == config.instagramPackage) reset()
    return outcome("background")
  }

  fun reset() {
    resetInternal()
    packageName = null
  }

  private fun resetInternal() {
    inReels = false
    screenConfidence = 0.0
    lowConfidenceStreak = 0
    lastPagerIndex = null
    indexStaticStreak = 0
    indexSuppressUntilMs = 0L
    lastCountedIndex = -1
    lastCountAtMs = 0L
    gestureMovePx = 0.0
    gestureVerticalPx = 0.0
    gestureCounted = false
    lastScrollAtMs = 0L
    pendingIndex = null
    pendingAtMs = 0L
    pendingConfidence = 0.0
    enteredReelsAtMs = 0L
    foregroundSinceMs = 0L
    lastObservationAtMs = 0L
    lastReason = "reset"
    lastState = "idle"
  }

  /**
   * Erişilebilirlik ağacından üretilen yapısal gözlem. İndeks değişimi burada
   * değerlendirilir; ekran Reels değilse hiçbir geçiş sayılmaz.
   */
  fun onObservation(signals: ScreenSignals, nowMs: Long): Outcome {
    if (packageName != config.instagramPackage) return outcome("no_package")
    if (nowMs - foregroundSinceMs < config.foregroundGraceMs) {
      lastObservationAtMs = nowMs
      return outcome("foreground_grace")
    }

    lastObservationAtMs = nowMs
    screenConfidence = signals.confidence.coerceIn(0.0, 1.0)

    // Yorumlar, profil, hikâye veya başka bir katman açıksa Reels bağlamı
    // bırakılır. Yorumdan aynı videoya dönüş yeni bir Reels sayılmaz.
    if (signals.modal || signals.story) {
      leaveReels("modal_or_story")
      return outcome("suppressed_modal")
    }

    if (!inReels) {
      if (screenConfidence >= config.enterConfidence) {
        inReels = true
        enteredReelsAtMs = nowMs
        lowConfidenceStreak = 0
        lastPagerIndex = signals.pagerIndex
        indexStaticStreak = 0
        indexSuppressUntilMs = 0L
        lastCountedIndex = -1
        pendingIndex = null
        lastState = "reels"
        lastReason = "entered_reels"
        return outcome("entered_reels", confidence = screenConfidence, index = signals.pagerIndex)
      }
      lastState = "not_reels"
      return outcome("not_reels", confidence = screenConfidence, index = signals.pagerIndex)
    }

    // Reels bağlamı zayıfladıysa hemen değil, iki ardışık gözlemde bırak.
    // Böylece ağaç bir an eksik gelse bile sayaç bağlamı titremez.
    if (screenConfidence < config.exitConfidence) {
      lowConfidenceStreak++
      if (lowConfidenceStreak >= 2) {
        leaveReels("confidence_drop")
        return outcome("left_reels", confidence = screenConfidence)
      }
    } else {
      lowConfidenceStreak = 0
    }

    val idx = signals.pagerIndex

    // Orta güvenle bekletilen indeks, sonraki gözlemde hâlâ aynıysa doğrulanır.
    val pending = pendingIndex
    if (pending != null) {
      if (nowMs - pendingAtMs > config.indexConfirmWindowMs) {
        pendingIndex = null
        pendingAtMs = 0L
        pendingConfidence = 0.0
        lastState = "pending_expired"
      } else if (idx != null && idx == pending) {
        pendingIndex = null
        pendingAtMs = 0L
        if (nowMs - enteredReelsAtMs >= config.foregroundGraceMs) {
          val result = count(pending, nowMs, "index_confirmed", maxOf(screenConfidence, pendingConfidence))
          pendingConfidence = 0.0
          if (result != null) return result
        }
      }
    }

    if (idx == null) {
      // Seçili sayfa yok: jest yedeği `onScroll` içinde çalışır. Yine de
      // bağlamın canlı olduğunu kaydet.
      lastState = "reels_no_index"
      return outcome("observation_no_index", confidence = screenConfidence)
    }

    if (lastPagerIndex == null) {
      lastPagerIndex = idx
      indexStaticStreak = 0
      lastState = "index_baseline"
      return outcome("index_baseline", confidence = screenConfidence, index = idx)
    }

    val previous = lastPagerIndex!!
    lastPagerIndex = idx
    if (idx == previous) {
      // Seçili sayfa hiç değişmiyorsa Instagram çoğu sürümde ViewPager2
      // indeksini dışa aktarmıyor olabilir. Bu durumu "indeks var" diye
      // yorumlayıp jest yedeğini sonsuza kadar kapatmak sayacın sıfırda
      // kalmasına yol açıyordu. İki gözlem sonrası yedeğe izin ver.
      indexStaticStreak++
      lastState = "reels"
      return outcome("index_same", confidence = screenConfidence, index = idx)
    }

    indexStaticStreak = 0

    // Yalnızca ileri geçiş sayılır. Geri kaydırma veya listenin yeniden
    // yüklenmesi sayacı şişirmez.
    if (idx <= previous) {
      lastState = "backward"
      return outcome("index_backward", confidence = screenConfidence, index = idx)
    }

    if (idx == lastCountedIndex) {
      lastState = "duplicate"
      return outcome("index_duplicate", confidence = screenConfidence, index = idx)
    }

    // Jest yedeği saydıysa aynı kaydırma için indeks değişimi ikinci kez
    // sayılmaz. İndeks yine de güncellenir; sonraki geçişler normal sayılır.
    if (nowMs < indexSuppressUntilMs) {
      lastState = "index_suppressed"
      return outcome("index_suppressed", confidence = screenConfidence, index = idx)
    }

    if (nowMs - enteredReelsAtMs < config.foregroundGraceMs) {
      lastState = "entry_grace"
      return outcome("index_entry_grace", confidence = screenConfidence, index = idx)
    }

    return when {
      screenConfidence >= config.highConfidence -> {
        count(idx, nowMs, "index_change_high", screenConfidence)
          ?: outcome("count_throttled", confidence = screenConfidence, index = idx)
      }
      screenConfidence >= config.mediumConfidence -> {
        pendingIndex = idx
        pendingAtMs = nowMs
        pendingConfidence = screenConfidence
        lastState = "pending"
        lastReason = "index_change_medium"
        outcome("index_pending", confidence = screenConfidence, index = idx)
      }
      else -> {
        lastState = "low_confidence"
        outcome("index_low_confidence", confidence = screenConfidence, index = idx)
      }
    }
  }

  /**
   * Ham kaydırma olayı. Sayfa indeksi kullanılabiliyorsa burada sayım yapılmaz
   * (indeks gözlemi birincil kaynaktır); indeks yoksa yüksek güvenli jest
   * yedeği devreye girer. Sıfır mesafeli olaylar hiçbir zaman sayılmaz.
   */
  fun onScroll(
    deltaX: Int,
    deltaY: Int,
    fromIndex: Int,
    toIndex: Int,
    screenHeightPx: Int,
    nowMs: Long,
  ): Outcome {
    if (packageName != config.instagramPackage || !inReels) {
      return outcome("scroll_outside_reels")
    }
    if (nowMs - foregroundSinceMs < config.foregroundGraceMs) {
      return outcome("scroll_grace")
    }

    val gap = if (lastScrollAtMs == 0L) Long.MAX_VALUE else nowMs - lastScrollAtMs
    if (gap > config.gestureIdleMs) {
      gestureMovePx = 0.0
      gestureVerticalPx = 0.0
      gestureCounted = false
    }
    lastScrollAtMs = nowMs

    val verticalPx = abs(deltaY).toDouble()
    var moved = (abs(deltaX) + abs(deltaY)).toDouble()
    if (fromIndex >= 0 && toIndex > fromIndex) {
      moved = maxOf(moved, (toIndex - fromIndex).toDouble() * pagePx(screenHeightPx))
    }
    if (moved <= 0.0) return outcome("zero_delta")

    gestureMovePx += moved
    gestureVerticalPx += verticalPx
    if (gestureCounted) return outcome("gesture_already_counted")

    // İndeks gerçekten değişiyorsa geçişi `onObservation` sayar. İndeks sabit
    // kalıyorsa (çoğu Instagram sürümünde olduğu gibi) jest yedeği devreye
    // girer; aksi halde sayaç hiç artmazdı.
    if (lastPagerIndex != null && indexStaticStreak < config.indexStaticObservations) {
      return outcome("index_primary")
    }

    if (gestureMovePx < pagePx(screenHeightPx) / 2.0) {
      return outcome("gesture_partial")
    }

    // Hikâye/keşfet gibi yatay sayfalayıcılar Reels sayılmaz. Reels dikey
    // kaydırmadır; delta bildirilmese bile dikey hareket görülmüş olmalı.
    if (gestureVerticalPx < pagePx(screenHeightPx) * 0.22) {
      return outcome("gesture_not_vertical", confidence = screenConfidence)
    }

    if (screenConfidence < config.gestureFallbackConfidence) {
      return outcome("gesture_low_confidence", confidence = screenConfidence)
    }

    gestureCounted = true
    val counted = count(-1, nowMs, "gesture_fallback_high", screenConfidence)
    if (counted?.counted == true) {
      indexSuppressUntilMs = nowMs + config.indexDoubleCountGuardMs
    }
    return counted ?: outcome("count_throttled", confidence = screenConfidence)
  }

  /**
   * Görünür arayüz değişikliği. Doğrudan sayım yapmaz; yalnızca tanılama ve
   * orta güvenli adayın canlılığını doğrulamak için kullanılır.
   */
  fun onContentChange(className: String?, nowMs: Long): Outcome {
    if (packageName != config.instagramPackage || !inReels) {
      return outcome("content_outside_reels")
    }
    val cls = className.orEmpty().lowercase()
    val isPagerLike = config.pagerHints.any { cls.contains(it) } ||
      config.reelsHints.any { cls.contains(it) }
    if (!isPagerLike) return outcome("content_ignored")
    // Sayım için hâlâ yapısal gözlem şart. Bu sinyal yalnızca bağlamı tazeler.
    return outcome("content_pager_signal", confidence = screenConfidence)
  }

  fun onTick(nowMs: Long): Outcome {
    if (packageName != config.instagramPackage) return outcome("tick_idle")
    if (inReels && lastObservationAtMs > 0L && nowMs - lastObservationAtMs > STALE_OBSERVATION_MS) {
      leaveReels("observation_stale")
      return outcome("observation_stale")
    }
    val pending = pendingIndex
    if (pending != null && nowMs - pendingAtMs > config.indexConfirmWindowMs) {
      pendingIndex = null
      pendingAtMs = 0L
      pendingConfidence = 0.0
      lastState = "pending_expired"
      return outcome("pending_expired")
    }
    if (lastScrollAtMs > 0L && nowMs - lastScrollAtMs > config.gestureIdleMs + 120L) {
      gestureMovePx = 0.0
      gestureVerticalPx = 0.0
      gestureCounted = false
      lastScrollAtMs = 0L
    }
    return outcome("tick")
  }

  fun diagnostics(nowMs: Long = System.currentTimeMillis()): Diagnostics = Diagnostics(
    packageName = packageName,
    inReels = inReels,
    screenConfidence = screenConfidence,
    pagerIndex = lastPagerIndex,
    state = lastState,
    lastReason = lastReason,
    lastObservationAtMs = lastObservationAtMs,
    lastCountAtMs = lastCountAtMs,
    lastCountedIndex = lastCountedIndex,
    pendingIndex = pendingIndex,
    foregroundSinceMs = foregroundSinceMs,
    enteredReelsAtMs = enteredReelsAtMs,
    observationAgeMs = if (lastObservationAtMs > 0L) nowMs - lastObservationAtMs else -1L,
  )

  private fun count(index: Int, nowMs: Long, reason: String, confidence: Double): Outcome? {
    if (nowMs - lastCountAtMs < config.countMinGapMs) return null
    if (index >= 0 && index == lastCountedIndex) return null
    lastCountAtMs = nowMs
    lastCountedIndex = index
    lastReason = reason
    lastState = "counted"
    return outcome(
      reason = reason,
      counted = true,
      confidence = confidence,
      index = if (index >= 0) index else lastPagerIndex,
    )
  }

  private fun leaveReels(reason: String) {
    inReels = false
    screenConfidence = 0.0
    lowConfidenceStreak = 0
    lastPagerIndex = null
    indexStaticStreak = 0
    indexSuppressUntilMs = 0L
    lastCountedIndex = -1
    pendingIndex = null
    pendingAtMs = 0L
    pendingConfidence = 0.0
    enteredReelsAtMs = 0L
    gestureMovePx = 0.0
    gestureVerticalPx = 0.0
    gestureCounted = false
    lastScrollAtMs = 0L
    lastState = "left"
    lastReason = reason
  }

  private fun outcome(
    reason: String,
    counted: Boolean = false,
    confidence: Double = screenConfidence,
    index: Int? = lastPagerIndex,
  ): Outcome = Outcome(
    counted = counted,
    confidence = confidence,
    reason = reason,
    inReels = inReels,
    screenConfidence = screenConfidence,
    pagerIndex = index,
  )

  private fun pagePx(screenHeightPx: Int): Double =
    (screenHeightPx.coerceAtLeast(480) * 0.8)

  companion object {
    /** Ağaç okunamazsa bayat bağlamla sayım yapılmasın. */
    private const val STALE_OBSERVATION_MS = 5_000L
  }
}
