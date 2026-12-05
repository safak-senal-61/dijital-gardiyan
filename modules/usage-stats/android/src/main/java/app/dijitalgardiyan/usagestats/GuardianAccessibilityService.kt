package app.dijitalgardiyan.usagestats

import android.accessibilityservice.AccessibilityService
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import app.dijitalgardiyan.usagestats.reels.AccessibilityNodeAnalyzer
import app.dijitalgardiyan.usagestats.reels.LimitEnforcementService
import app.dijitalgardiyan.usagestats.reels.ReelsCounter
import app.dijitalgardiyan.usagestats.reels.ReelsDate
import app.dijitalgardiyan.usagestats.reels.ReelsDetectionConfig
import app.dijitalgardiyan.usagestats.reels.ReelsDetectionEngine
import app.dijitalgardiyan.usagestats.reels.ReelsRepository
import app.dijitalgardiyan.usagestats.reels.ReelsSettingsStore
import app.dijitalgardiyan.usagestats.reels.ReelsTrackingEvents
import java.util.TimeZone

/**
 * Ön plandaki uygulamanın paket adını `TYPE_WINDOW_STATE_CHANGED` olayından okur,
 * sosyal medya kaydırmalarını `TYPE_VIEW_SCROLLED` üzerinden paket bazında sayar
 * ve telefon sallandığında üst özet kartını (`TopPeekOverlay`) gösterir.
 *
 * Ekran metnini okumaz: yalnızca olay türü, kaydırma deltası ve görünüm sınıf adı
 * kullanılır. `canRetrieveWindowContent` açık olmasının tek sebebi, Android'in
 * `TYPE_VIEW_SCROLLED` / `TYPE_WINDOW_CONTENT_CHANGED` olaylarını bu servise
 * gerçekten teslim etmesidir.
 */
class GuardianAccessibilityService : AccessibilityService() {

  private var lastBlockedPkg: String? = null
  private var lastBlockedAtMs: Long = 0L
  private var currentForegroundPkg: String? = null
  private var lastEventAtMs: Long = 0L
  private var lastTickAtMs: Long = 0L
  private var lastReconcileAtMs: Long = 0L
  private var lastUsageRefreshAtMs: Long = 0L
  private var lastEnforceAtMs: Long = 0L
  private var usageMap: Map<String, Long> = emptyMap()
  private var ticking = false
  /** Ön plandaki uygulamanın kesintisiz görüldüğü ilk an. */
  private var foregroundSinceMs: Long = 0L

  private val handler = Handler(Looper.getMainLooper())
  private lateinit var overlay: TopPeekOverlay
  private lateinit var shakeDetector: ShakeDetector
  private val reelsEngine = ReelsDetectionEngine()
  private val reelsAnalyzer = AccessibilityNodeAnalyzer()
  private var lastReelsObserveAtMs = 0L
  private var lastReelsInState: Boolean? = null
  private val reelsConfig = ReelsDetectionConfig()
  /** Kaydırma sonrası ağacı bir kez tazelemek için; her olayda tarama yapılmaz. */
  private val reelsScrollObservation = Runnable {
    val now = System.currentTimeMillis()
    runCatching { observeInstagramReels(now, force = true) }
  }

  private val tick = object : Runnable {
    override fun run() {
      ticking = true
      lastBeatMs = System.currentTimeMillis()
      runCatching { settleGesture() }
      val now = System.currentTimeMillis()
      // Pencere değişimleri anında değerlendirilir; yoklama 2 saniyede bir
      // yapılır. Böylece kilit denetimi gecikmeden çalışırken gereksiz
      // SharedPreferences okumaları yarıya iner.
      if (now - lastEnforceAtMs >= 2_000L) {
        lastEnforceAtMs = now
        runCatching { enforce() }
      }
      runCatching { tickReels(now) }
      if (isScreenOn()) handler.postDelayed(this, 2_000L) else ticking = false
    }
  }

  private val screenReceiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      when (intent?.action) {
        Intent.ACTION_SCREEN_ON, Intent.ACTION_USER_PRESENT -> {
          syncShakeState()
          // Ekran açıldığında uygulama "yeniden girilmiş" sayılır: akış kartı
          // açılışta sayılmasın diye sayaç bağlamı sıfırdan kurulur.
          resetSocialContext()
          startTicking()
        }
        Intent.ACTION_SCREEN_OFF -> {
          shakeDetector.stop()
          overlay.dismiss()
          handler.removeCallbacks(tick)
          handler.removeCallbacks(reelsScrollObservation)
          ticking = false
          reelsEngine.onBackground()
          runCatching { ReelsCounter.endSession(this@GuardianAccessibilityService) }
          resetSocialContext()
          currentForegroundPkg = null
        }
      }
    }
  }

  override fun onServiceConnected() {
    super.onServiceConnected()
    instance = this
    overlay = TopPeekOverlay(this)
    shakeDetector = ShakeDetector(this) { showPeekCard() }
    screenHeightPx = resources.displayMetrics.heightPixels.coerceAtLeast(480)
    // Olay maskesini çalışma anında da teyit et: XML'de beyan edilen türlerin
    // yanı sıra etkileşimli pencereleri de isteyelim.
    runCatching {
      val info = serviceInfo ?: return@runCatching
      info.eventTypes = AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED or
        AccessibilityEvent.TYPE_VIEW_SCROLLED or
        AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED
      info.flags = info.flags or
        android.accessibilityservice.AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS or
        android.accessibilityservice.AccessibilityServiceInfo.FLAG_INCLUDE_NOT_IMPORTANT_VIEWS
      info.notificationTimeout = 60L
      serviceInfo = info
    }

    val filter = IntentFilter().apply {
      addAction(Intent.ACTION_SCREEN_ON)
      addAction(Intent.ACTION_SCREEN_OFF)
      addAction(Intent.ACTION_USER_PRESENT)
    }
    registerReceiver(screenReceiver, filter)
    // Ön plan servisi süreci canlı tutar; Android arka plandaki uygulamalara ivmeölçer vermez.
    runCatching { GuardianMonitorService.syncServiceState(this) }
    runCatching { syncShakeState() }
    startTicking()
    // Olay tabanlı sayaç bazı sürümlerde kaydırma olayı hiç almayabilir; bağımsız
    // yedek yöntem: akıştaki seçili sayfa indeksini yoklayarak geçişi yakala.
    handler.removeCallbacks(pagePoller)
    handler.postDelayed(pagePoller, PAGE_POLL_MS)
  }

  override fun onDestroy() {
    if (instance === this) instance = null
    handler.removeCallbacks(tick)
    handler.removeCallbacks(pagePoller)
    handler.removeCallbacks(reelsScrollObservation)
    runCatching { unregisterReceiver(screenReceiver) }
    if (::shakeDetector.isInitialized) shakeDetector.stop()
    if (::overlay.isInitialized) overlay.dismiss()
    reelsEngine.onBackground()
    runCatching { ReelsCounter.endSession(this) }
    super.onDestroy()
  }

  private fun isScreenOn(): Boolean =
    (getSystemService(Context.POWER_SERVICE) as? PowerManager)?.isInteractive ?: true

  private fun startTicking() {
    if (ticking) return
    lastTickAtMs = System.currentTimeMillis()
    handler.removeCallbacks(tick)
    handler.post(tick)
  }

  fun syncShakeState() {
    if (!::shakeDetector.isInitialized) return
    if (isScreenOn() && GuardianPolicyStore.isShakePeekEnabled(this)) {
      shakeDetector.start()
    } else {
      shakeDetector.stop()
    }
  }

  private fun isIgnoredWindowPackage(pkg: String): Boolean =
    pkg == "com.android.systemui" || pkg == "android" || pkg.contains("inputmethod") ||
      pkg.contains("honeyboard") || pkg.contains("keyboard")

  /** Pencere olayı kaçmış olabilir: kullanım olaylarındaki daha yeni bir ön plan bilgisini kabul eder. */
  private fun reconcileForeground() {
    val now = System.currentTimeMillis()
    if (now - lastReconcileAtMs < 2_500L) return
    lastReconcileAtMs = now
    val fg = UsageSnapshot.currentForeground(this) ?: return
    if (fg.second > lastEventAtMs + 500L && fg.first != currentForegroundPkg && !isIgnoredWindowPackage(fg.first)) {
      currentForegroundPkg = fg.first
      foregroundSinceMs = now
      // Ön plan bilgisi pencere olayı olmadan değiştiyse sayaç bağlamı da
      // sıfırlanır; aksi halde yeni uygulamanın ilk olayları sayılabilir.
      resetSocialContext()
      resetGesture(fg.first)
      resetPager(fg.first)
    }
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (event == null) return

    if (event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
      val pkg = event.packageName?.toString() ?: return
      if (isIgnoredWindowPackage(pkg)) return
      lastEventAtMs = System.currentTimeMillis()
      val previous = currentForegroundPkg
      if (pkg != currentForegroundPkg) {
        currentForegroundPkg = pkg
        foregroundSinceMs = lastEventAtMs
        // Uygulamaya giriş/çıkışta akış sayaç bağlamı sıfırlanır. Böylece
        // Reels listesi geri yüklendiğinde sayfa indeksi değişse bile bu bir
        // "kaydırma" olarak sayılmaz.
        if (previous != null && previous != pkg) resetSocialContext()
        resetGesture(pkg)
        resetPager(pkg)
        // Sadece sosyal uygulamaya gerçek girişler sayılır; uygulama içi
        // pencere/diyalog değişimleri sayılmaz.
        if (SocialStatsStore.isSocialApp(pkg)) SocialStatsStore.recordTransition(this, pkg)
      }
      if (pkg == reelsConfig.instagramPackage) {
        reelsEngine.onForeground(pkg, lastEventAtMs)
        if (ReelsSettingsStore.load(this).trackingEnabled) {
          handler.postDelayed({
            if (currentForegroundPkg == pkg) runCatching { observeInstagramReels(System.currentTimeMillis(), force = true) }
          }, 260L)
        }
      } else if (previous == reelsConfig.instagramPackage && pkg != previous) {
        reelsEngine.onBackground(previous)
        runCatching { ReelsCounter.endSession(this) }
        ReelsRepository.log(this, "leave", 0.0, "instagram_background", lastEventAtMs)
      }
      startTicking()
      runCatching { enforce() }
      return
    }

    // İçerik olaylarında paket adı bazı uygulamalarda boş gelir; ön plan bilgisiyle tamamlanır.
    val pkg = event.packageName?.toString() ?: currentForegroundPkg ?: return

    when (event.eventType) {
      AccessibilityEvent.TYPE_VIEW_SCROLLED -> {
        if (pkg == reelsConfig.instagramPackage) {
          handleInstagramScroll(event, pkg)
        } else {
          countScroll(event, pkg)
        }
      }
      AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED -> {
        if (pkg == reelsConfig.instagramPackage) {
          if (ReelsSettingsStore.load(this).trackingEnabled) {
            val now = System.currentTimeMillis()
            val outcome = reelsEngine.onContentChange(event.className?.toString(), now)
            if (now - lastReelsObserveAtMs >= reelsConfig.observeThrottleMs) {
              observeInstagramReels(now, force = false)
            } else {
              handleReelsOutcome(outcome, now)
            }
          }
        } else {
          countFeedChange(event, pkg)
        }
      }
      else -> Unit
    }
  }

  private var screenHeightPx = 1080

  /** Açık jest (parmak sürükleme) durumu; tek jest tek sayım kuralını korur. */
  private var feedPkg: String? = null
  private var lastScrollAtMs = 0L
  private var gestureMovePx = 0L
  private var gestureCounted = 0
  private var lastCountAtMs = 0L
  private var lastCountPkg: String? = null

  /** Uygulamadan çıkışta/ekran kapanışında tüm akış sayaç bağlamını temizler. */
  private fun resetSocialContext() {
    feedPkg = null
    lastScrollAtMs = 0L
    gestureMovePx = 0L
    gestureCounted = 0
    currentPagePkg = null
    lastPageIndex = -1
    lastPageCountAtMs = 0L
  }

  /** Bir "sayfa" (bir reels/video geçişi) sayılan dikey mesafe. */
  private fun pagePx(): Long = (screenHeightPx.toLong() * 8L / 10L).coerceAtLeast(400L)

  private fun resetGesture(pkg: String?) {
    feedPkg = pkg
    lastScrollAtMs = 0L
    gestureMovePx = 0L
    gestureCounted = 0
  }

  /**
   * Sayım için gerçekten sosyal medya uygulaması ön planda mı?
   * Yalnızca gerçekten ön planda olan paket sayılır; uygulamadan çıkıldıktan
   * sonra kuyrukta kalan olaylar sayaca dahil edilmez. Uygulama yeni
   * açıldığında/geri döndüğünde kısa bir ısınma süresi beklenir.
   */
  private fun isCountingContext(pkg: String): Boolean {
    if (!SocialStatsStore.isSocialApp(pkg)) return false
    if (!isScreenOn()) return false
    if (pkg != currentForegroundPkg) return false
    return System.currentTimeMillis() - foregroundSinceMs >= COUNT_GRACE_MS
  }

  /**
   * Kaydırma sayacı. Sayım yalnızca gerçek sinyallere dayanır:
   *  - `scrollDeltaX/Y` (raporlandığında gerçek piksel mesafesi),
   *  - `fromIndex/toIndex` değişimi (liste/sayfa indeksi).
   * Sıfır mesafeli olaylar (liste hazırlanması, uygulamaya dönüş) sayılmaz.
   * Tek parmak hareketi tek geçiş sayılır; fırlatma artıkları şişirmez.
   */
  private fun countScroll(event: AccessibilityEvent, pkg: String) {
    // Instagram artık ReelsDetectionEngine tarafından ayrı değerlendirilir;
    // genel sosyal sayaç aynı kaydırmayı ikinci kez saymaz.
    if (pkg == reelsConfig.instagramPackage) return
    if (!isCountingContext(pkg)) return
    val now = System.currentTimeMillis()
    if (feedPkg != pkg) resetGesture(pkg)

    val gap = if (lastScrollAtMs == 0L) Long.MAX_VALUE else now - lastScrollAtMs
    if (gap > GESTURE_IDLE_MS) {
      gestureMovePx = 0L
      gestureCounted = 0
    }
    lastScrollAtMs = now

    var moved = Math.abs(event.scrollDeltaY).toLong() + Math.abs(event.scrollDeltaX).toLong()
    if (event.fromIndex >= 0 && event.toIndex > event.fromIndex) {
      moved = maxOf(moved, (event.toIndex - event.fromIndex).toLong() * pagePx())
    }
    if (moved <= 0L) return
    gestureMovePx += moved

    if (gestureCounted == 0 && gestureMovePx >= pagePx() / 2) {
      gestureCounted = 1
      recordScrollCount(pkg, now)
    }
  }

  /** Jest bittiğinde yalnızca durumu kapatır; kendi başına sayım yapmaz. */
  private fun settleGesture() {
    if (feedPkg == null || lastScrollAtMs == 0L) return
    val now = System.currentTimeMillis()
    if (now - lastScrollAtMs < GESTURE_IDLE_MS + 120L) return
    lastScrollAtMs = 0L
    gestureMovePx = 0L
    gestureCounted = 0
  }

  private fun recordScrollCount(pkg: String, now: Long) {
    if (lastCountPkg == pkg && now - lastCountAtMs < COUNT_MIN_GAP_MS) return
    lastCountPkg = pkg
    lastCountAtMs = now
    SocialStatsStore.recordScroll(this, pkg, now)
  }

  /**
   * Tam ekran akışlarda (Reels, Shorts, TikTok, hikâye) kaydırma olayı hiç
   * gelmediğinde yalnızca açık bir jest sırasında gelen sayfa/viewpager
   * değişimini sayar. Uygulama açılışında, geri dönüşte veya kendiliğinden
   * oynayan akışlarda sayım yapmaz.
   */
  private fun countFeedChange(event: AccessibilityEvent, pkg: String) {
    if (pkg == reelsConfig.instagramPackage) return
    if (!isCountingContext(pkg)) return
    if (feedPkg != pkg || lastScrollAtMs == 0L) return
    // Sıfır mesafeli bir olay jesti açmış olsa bile sayım yapılmaz.
    if (gestureMovePx <= 0L || gestureCounted > 0) return
    val cls = event.className?.toString().orEmpty().lowercase()
    if (PAGE_CLASS_HINTS.none { cls.contains(it) }) return
    val now = System.currentTimeMillis()
    if (now - lastScrollAtMs > 1_400L) return
    if (lastCountPkg == pkg && now - lastCountAtMs < FEED_STEP_MS) return
    gestureCounted = 1
    recordScrollCount(pkg, now)
  }

  private var currentPagePkg: String? = null
  private var lastPageIndex = -1
  private var lastPageCountAtMs = 0L

  private fun resetPager(pkg: String?) {
    currentPagePkg = pkg
    lastPageIndex = -1
    lastPageCountAtMs = 0L
  }

  private val pagePoller = object : Runnable {
    override fun run() {
      runCatching { pollPagerIndex() }
      handler.postDelayed(this, PAGE_POLL_MS)
    }
  }

  /**
   * Yedek sayaç: kaydırma olayı hiç gelmese bile, akıştaki kaydırılabilir kabın
   * seçili/odaklı çocuk indeksini yoklar. İndeks değiştiğinde bir video/hikâye
   * geçişi sayılır. Uygulamaya yeni girildiğinde ilk indeks yalnızca başlangıç
   * noktası olarak kaydedilir, sayılmaz. Yalnızca yapı (sınıf, çocuk sırası)
   * okunur; metin okunmaz.
   */
  private fun pollPagerIndex() {
    if (!isScreenOn()) return
    val pkg = currentForegroundPkg ?: return
    val now = System.currentTimeMillis()
    if (pkg == reelsConfig.instagramPackage) {
      // Instagram için genel sayfalayıcı sayacı yerine güven skorlu Reels
      // gözlemi çalışır; aynı kaydırma iki kez sayılmaz.
      if (now - foregroundSinceMs >= PAGE_POLL_GRACE_MS) {
        observeInstagramReels(now, force = false)
      }
      return
    }
    if (!SocialStatsStore.isSocialApp(pkg)) return
    if (now - foregroundSinceMs < PAGE_POLL_GRACE_MS) return
    if (currentPagePkg != pkg) {
      currentPagePkg = pkg
      lastPageIndex = -1
    }
    val idx = runCatching { findSelectedPageIndex() }.getOrNull() ?: return
    if (idx < 0) return
    if (lastPageIndex < 0) {
      lastPageIndex = idx
      return
    }
    if (idx == lastPageIndex) return
    lastPageIndex = idx
    if (now - lastPageCountAtMs < PAGE_COUNT_MIN_GAP_MS) return
    lastPageCountAtMs = now
    SocialStatsStore.recordScroll(this, pkg, now)
  }

  /** Kaydırılabilir bir kap içinde seçili/odaklı çocuğun sırasını döndürür. */
  private fun findSelectedPageIndex(): Int? {
    val root = rootInActiveWindow ?: return null
    val queue = ArrayDeque<Pair<AccessibilityNodeInfo, Int>>()
    queue.add(root to 0)
    var visited = 0
    while (queue.isNotEmpty() && visited < MAX_SCAN_NODES) {
      val (node, depth) = queue.removeFirst()
      visited++
      if (node.isScrollable && node.childCount in 2..40) {
        for (i in 0 until node.childCount) {
          val child = node.getChild(i) ?: continue
          if (child.isSelected || child.isAccessibilityFocused) return i
        }
      }
      if (depth < MAX_SCAN_DEPTH) {
        for (i in 0 until node.childCount) {
          val child = node.getChild(i) ?: continue
          queue.add(child to depth + 1)
        }
      }
    }
    return null
  }

  /**
   * Instagram ön plandayken yapısal ağacı yüksek güvenle analiz eder. Tarama
   * yalnızca görünüm kimliği/sınıf/seçili durum okur; metin veya içerik
   * saklanmaz. Ağaç okunamazsa motor bayat bağlamla sayım yapmaz.
   */
  private fun observeInstagramReels(nowMs: Long, force: Boolean) {
    if (!isScreenOn()) return
    val pkg = currentForegroundPkg ?: return
    if (pkg != reelsConfig.instagramPackage) return
    val settings = ReelsSettingsStore.load(this)
    if (!settings.trackingEnabled) {
      if (reelsEngine.diagnostics(nowMs).packageName != null) {
        reelsEngine.reset()
        runCatching { ReelsCounter.endSession(this, nowMs) }
        lastReelsInState = false
      }
      return
    }
    if (!force && nowMs - lastReelsObserveAtMs < reelsConfig.observeThrottleMs) return
    lastReelsObserveAtMs = nowMs
    reelsEngine.onForeground(pkg, nowMs)
    val signals = runCatching {
      reelsAnalyzer.analyze(rootInActiveWindow, screenHeightPx = screenHeightPx)
    }.getOrNull() ?: ReelsDetectionEngine.ScreenSignals(confidence = 0.0)
    val outcome = reelsEngine.onObservation(signals, nowMs)
    handleReelsOutcome(outcome, nowMs)
  }

  /** Ham kaydırma yalnızca indeks yokken yüksek güvenli yedek olarak sayılır. */
  private fun handleInstagramScroll(event: AccessibilityEvent, pkg: String) {
    if (!ReelsSettingsStore.load(this).trackingEnabled) return
    val now = System.currentTimeMillis()
    reelsEngine.onForeground(pkg, now)
    // Kaydırma olayı geldikten sonra ağaç eski sayfayı gösterebilir. Kısa bir
    // gecikmeyle yeni sayfayı bir kez oku; aksi halde indeks hiç güncellenmez
    // ve Reels sayacı sessizce sıfırda kalır.
    handler.removeCallbacks(reelsScrollObservation)
    handler.postDelayed(reelsScrollObservation, reelsConfig.scrollObserveDelayMs)
    val outcome = reelsEngine.onScroll(
      deltaX = event.scrollDeltaX,
      deltaY = event.scrollDeltaY,
      fromIndex = event.fromIndex,
      toIndex = event.toIndex,
      screenHeightPx = screenHeightPx,
      nowMs = now,
    )
    handleReelsOutcome(outcome, now)
  }

  /**
   * Motorun ürettiği tek kararı sayaç/oturum/olay katmanına uygular. Yalnızca
   * motor `counted=true` dediğinde yazım yapılır; her kaydırma sayılmaz.
   */
  private fun handleReelsOutcome(outcome: ReelsDetectionEngine.Outcome, nowMs: Long) {
    if (outcome.counted) {
      val stats = runCatching {
        ReelsCounter.recordConfirmedReel(
          context = this,
          nowMs = nowMs,
          confidence = outcome.confidence,
          reason = outcome.reason,
        )
      }.getOrNull()
      if (stats != null) {
        runCatching {
          LimitEnforcementService.maybeEnforce(
            context = this,
            packageName = reelsConfig.instagramPackage,
            displayName = AppLabels.resolve(this, reelsConfig.instagramPackage),
            nowMs = nowMs,
          )
        }
      }
    }

    val diag = reelsEngine.diagnostics(nowMs)
    val changed = lastReelsInState != diag.inReels
    if (changed) {
      val entered = diag.inReels
      lastReelsInState = entered
      ReelsTrackingEvents.emitTrackingState(entered, diag.screenConfidence)
      ReelsRepository.log(
        this,
        if (entered) "enter" else "exit",
        diag.screenConfidence,
        outcome.reason,
        nowMs,
      )
    }
    runCatching { ReelsCounter.tickSession(this, diag.inReels, nowMs) }
  }

  /** İki saniyelik servis döngüsü: bağlamı tazeler, bayat gözlemi kapatır. */
  private fun tickReels(nowMs: Long) {
    val pkg = currentForegroundPkg
    val diag = reelsEngine.diagnostics(nowMs)
    if (pkg != reelsConfig.instagramPackage) {
      if (diag.packageName != null) {
        reelsEngine.onBackground(pkg)
        runCatching { ReelsCounter.endSession(this, nowMs) }
        if (lastReelsInState != false) {
          lastReelsInState = false
          ReelsTrackingEvents.emitTrackingState(false, 0.0)
        }
      }
      return
    }
    val settings = ReelsSettingsStore.load(this)
    if (!settings.trackingEnabled) {
      if (diag.packageName != null) {
        reelsEngine.reset()
        runCatching { ReelsCounter.endSession(this, nowMs) }
        lastReelsInState = false
      }
      return
    }
    reelsEngine.onForeground(pkg, nowMs)
    // İki saniyelik servis döngüsünde de yapısal gözlem tazelenir. Sayfa
    // yoklayıcısı ayrı çalışsa bile bu, uzun içerik değişikliklerinde indeksin
    // bayat kalmasını önler.
    if (nowMs - lastReelsObserveAtMs >= reelsConfig.observeThrottleMs) {
      observeInstagramReels(nowMs, force = false)
    }
    handleReelsOutcome(reelsEngine.onTick(nowMs), nowMs)
  }

  private fun maybeEnforceReels(pkg: String, nowMs: Long) {
    if (pkg != reelsConfig.instagramPackage) return
    val settings = ReelsSettingsStore.load(this)
    if (!settings.trackingEnabled || !settings.enforcementEnabled) return
    runCatching {
      LimitEnforcementService.maybeEnforce(
        context = this,
        packageName = pkg,
        displayName = AppLabels.resolve(this, pkg),
        nowMs = nowMs,
      )
    }
  }

  /** Her saniye ve her pencere değişiminde çalışır: sayaçları işler, gerekirse kilit ekranını açar. */
  private fun enforce() {
    val now = System.currentTimeMillis()
    val elapsed = now - lastTickAtMs
    val dt = (elapsed / 1000L).coerceIn(0L, 3L)
    if (elapsed > 3_000L) lastTickAtMs = now else if (dt > 0L) lastTickAtMs += dt * 1000L

    reconcileForeground()
    val pkg = currentForegroundPkg ?: return
    if (pkg == packageName || pkg in UsageSnapshot.hiddenPackages(this)) {
      CycleEngine.tick(this, null, now, dt)
      return
    }

    val cycleLockedUntil = CycleEngine.tick(this, pkg, now, dt)
    if (GuardianPolicyStore.isBypassed(this, pkg, now)) return

    var decisionReason: String? = null
    var endMs = 0L
    if (cycleLockedUntil != null) {
      decisionReason = "CYCLE"
      endMs = cycleLockedUntil
    } else {
      val limits = GuardianPolicyStore.loadLimits(this)
      if (limits.any { it.enabled && it.dailyLimitSeconds > 0 } && now - lastUsageRefreshAtMs > 20_000L) {
        lastUsageRefreshAtMs = now
        usageMap = runCatching { UsageSnapshot.todayMap(this) }.getOrDefault(usageMap)
      }
      val focus = GuardianPolicyStore.loadFocusRule(this)
      val decision = LimitEvaluator.evaluate(
        packageName = pkg,
        ownPackageName = packageName,
        nowEpochMs = now,
        zone = TimeZone.getDefault(),
        focus = focus,
        limits = limits,
        todayUsageSecondsByPackage = usageMap,
      )
      if (!decision.blocked) {
        maybeEnforceReels(pkg, now)
        return
      }
      decisionReason = decision.reason?.name ?: ""
      if (decision.reason == LimitEvaluator.BlockReason.FOCUS) endMs = focus.endEpochMs
    }

    if (pkg == lastBlockedPkg && (now - lastBlockedAtMs) < 1_500L) return
    lastBlockedPkg = pkg
    lastBlockedAtMs = now
    runCatching { GuardianPolicyStore.recordBlocked(this, pkg, now) }

    val overlayIntent = Intent(this, BlockOverlayActivity::class.java).apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      putExtra(BlockOverlayActivity.EXTRA_PACKAGE_NAME, pkg)
      putExtra(BlockOverlayActivity.EXTRA_DISPLAY_NAME, AppLabels.resolve(this@GuardianAccessibilityService, pkg))
      putExtra(BlockOverlayActivity.EXTRA_REASON, decisionReason)
      putExtra(BlockOverlayActivity.EXTRA_END_MS, endMs)
    }
    runCatching { startActivity(overlayIntent) }
    // Yalnızca kilit ekranı gerçekten açılamadıysa uygulamadan çıkar. Aksi halde
    // kullanıcı kilit açıldığında Instagram'da kaldığı yerden devam edebilmeli.
    handler.postDelayed({
      if (currentForegroundPkg == pkg && !BlockOverlayActivity.isVisible) {
        performGlobalAction(GLOBAL_ACTION_HOME)
      }
    }, 1_400L)
  }

  private fun showPeekCard() {
    if (!GuardianPolicyStore.isShakePeekEnabled(this)) return
    reconcileForeground()
    val now0 = System.currentTimeMillis()
    val hidden = UsageSnapshot.hiddenPackages(this)
    val fg = currentForegroundPkg?.takeIf { it != packageName && it !in hidden }
    val focus0 = GuardianPolicyStore.loadFocusRule(this)
    val cycles0 = CycleEngine.load(this)
    val limits0 = GuardianPolicyStore.loadLimits(this)
    val locked0 = cycles0.filter { it.lockedUntilMs > now0 }.sortedBy { it.lockedUntilMs }
    val lastBlocked = GuardianPolicyStore.lastBlockedPackage(this)?.takeIf { p ->
      p != packageName && now0 - GuardianPolicyStore.lastBlockedAt(this) < CONTEXT_TTL_MS
    }
    // Kartın bağlamı: önce gerçekten kilitli olan uygulama, sonra odak kilidi,
    // sonra az önce engellenen, en son ön plandaki uygulama. Böylece kullanıcı
    // ana ekrandayken de "hangi uygulama kilitli" sorusu doğru cevaplanır.
    val foregroundLocked = fg != null &&
      ((focus0.active && fg in focus0.blockedApps) || locked0.any { it.pkg == fg })
    val contextPkg = when {
      foregroundLocked -> fg
      locked0.isNotEmpty() -> locked0.first().pkg
      focus0.active && focus0.blockedApps.isNotEmpty() -> focus0.blockedApps.first()
      lastBlocked != null -> lastBlocked
      else -> fg
    }
    val hasRules = cycles0.isNotEmpty() || focus0.active || limits0.any { it.enabled }
    val appName = when {
      contextPkg != null -> AppLabels.resolve(this, contextPkg)
      hasRules -> "Genel Bakış"
      else -> "Ana Ekran"
    }
    val usageMap = runCatching { UsageSnapshot.todayMap(this) }.getOrDefault(emptyMap())
    val social = SocialStatsStore.snapshot(this)
    val isApp = contextPkg != null

    overlay.show {
      val now = System.currentTimeMillis()
      val focus = GuardianPolicyStore.loadFocusRule(this)
      val cycles = CycleEngine.load(this)
      val target = contextPkg
      val usedSec = target?.let { usageMap[it] ?: 0L } ?: 0L
      val totalSec = usageMap.values.sum()

      val usageLine = if (isApp) {
        "$appName · bugün ${fmtDuration(usedSec)}\nToplam ekran süresi: ${fmtDuration(totalSec)}"
      } else {
        "Bugün toplam ekran süresi: ${fmtDuration(totalSec)}"
      }

      // Kilit satırları her saniye yeniden hesaplanır; geri sayım canlı kalır.
      val lines = mutableListOf<String>()
      val focusLeft = if (focus.active && now < focus.endEpochMs) focus.endEpochMs - now else null
      val targetCycle = target?.let { p -> cycles.firstOrNull { it.pkg == p } }
      val targetInFocus = target != null && focus.active && target in focus.blockedApps
      val targetHasLimit = target != null && limits0.any { it.enabled && it.appIdentifier == target }
      val reelsSettings = ReelsSettingsStore.load(this)
      val reelsDaily = if (target == reelsConfig.instagramPackage && reelsSettings.trackingEnabled) {
        runCatching { ReelsCounter.daily(this, now) }.getOrNull()
      } else {
        null
      }
      val reelsBreak = if (target == reelsConfig.instagramPackage && reelsSettings.trackingEnabled) {
        runCatching { LimitEnforcementService.snapshot(this, now) }.getOrNull()
          ?.takeIf { it.blocked && it.breakEndMs > now }
      } else {
        null
      }

      when {
        target != null && targetCycle != null && targetCycle.lockedUntilMs > now ->
          lines += "$appName kilitli · açılmasına ${fmtClock((targetCycle.lockedUntilMs - now) / 1000L)}"
        target != null && targetInFocus && focusLeft != null ->
          lines += "$appName odak kilidinde · kalan ${fmtClock(focusLeft / 1000L)}"
        target != null && (targetCycle != null || targetHasLimit) -> {
          val described = CycleEngine.describe(this, target, now)
          lines += if (described != null) {
            "$appName · $described"
          } else {
            "$appName · ${LimitEvaluator.describeRemainingLock(target, now, TimeZone.getDefault(), focus, limits0, usageMap)}"
          }
        }
      }

      if (focusLeft != null && !targetInFocus) {
        lines += "Odak kilidi · kalan ${fmtClock(focusLeft / 1000L)}"
      }

      // Reels molası normal döngü kilidi değildir; ayrı satırda canlı kalan
      // süreyi göster. `TopPeekOverlay` her saniye provider'ı yeniden çağırır.
      if (reelsBreak != null) {
        val leftSec = ((reelsBreak.breakEndMs - now) / 1000L).coerceAtLeast(0L)
        lines += "Instagram Reels molası · kalan ${fmtClock(leftSec)}"
      }

      if (reelsDaily != null) {
        val limit = reelsSettings.limitForWeekday(ReelsDate.isoWeekday(now))
        lines += if (reelsSettings.enforcementEnabled && limit > 0) {
          val remaining = (limit - reelsDaily.totalReels).coerceAtLeast(0)
          "Instagram Reels · bugün ${reelsDaily.totalReels} · kalan $remaining"
        } else {
          "Instagram Reels · bugün ${reelsDaily.totalReels} (limit kapalı)"
        }
      }

      cycles
        .filter { it.pkg != target && it.lockedUntilMs > now }
        .sortedBy { it.lockedUntilMs }
        .take(3)
        .forEach { cy ->
          lines += "${AppLabels.resolve(this, cy.pkg)} kilitli · açılmasına ${fmtClock((cy.lockedUntilMs - now) / 1000L)}"
        }

      // Hiçbir kilit/limit yoksa açıkça söyle. Kural varsa ama şu an kilit yoksa
      // "kilit yok" yerine kuralların durumunu göster.
      if (lines.isEmpty()) {
        if (!hasRules) {
          lines += "Aktif uygulama kilidi yok"
        } else {
          focusLeft?.let { lines += "Odak kilidi · kalan ${fmtClock(it / 1000L)}" }
          cycles
            .filter { it.lockedUntilMs <= now && it.pkg != target }
            .take(2)
            .forEach { cy ->
              lines += "${AppLabels.resolve(this, cy.pkg)} · ${CycleEngine.describe(this, cy.pkg, now) ?: "kural izleniyor"}"
            }
          if (lines.isEmpty()) lines += "Limitler açık · şu an kilitli uygulama yok"
        }
      }

      val lockLine = lines.joinToString("\n")
      val lockActive = cycles.any { it.lockedUntilMs > now } || focusLeft != null || reelsBreak != null

      val pkgSocial = target?.let { p -> social.byApp.firstOrNull { it.packageName == p } }
      val socialLine = when {
        reelsDaily != null ->
          "Instagram Reels: bugün ${reelsDaily.totalReels} geçiş · ${fmtDuration(reelsDaily.reelsDurationMs / 1000L)} Reels süresi"
        pkgSocial != null ->
          "${pkgSocial.displayName}: ~${pkgSocial.scrolls} kaydırma/video · ${pkgSocial.transitions} açılış"
        else ->
          "Sosyal medya bugün: ~${social.totalScrolls} kaydırma/video · ${social.totalTransitions} açılış"
      }

      TopPeekOverlay.CardData(
        title = appName,
        usageLine = usageLine,
        lockLine = lockLine,
        socialLine = socialLine,
        holdOpen = lockActive,
      )
    }
  }

  private fun fmtDuration(seconds: Long): String {
    val m = seconds / 60L
    return if (m >= 60) "${m / 60} sa ${m % 60} dk" else "$m dk"
  }

  private fun fmtClock(seconds: Long): String {
    val s = seconds.coerceAtLeast(0L)
    val h = s / 3600L
    val m = (s % 3600L) / 60L
    val sec = s % 60L
    return if (h > 0) "%d:%02d:%02d".format(h, m, sec) else "%02d:%02d".format(m, sec)
  }

  private fun resolveAppName(pkg: String, limits: List<LimitEvaluator.LimitRule>): String =
    AppLabels.resolve(this, pkg)

  override fun onInterrupt() {
    if (::overlay.isInitialized) overlay.dismiss()
  }

  companion object {
    /** Bir parmak hareketinin bittiğini anladığımız sessizlik süresi. */
    private const val GESTURE_IDLE_MS = 220L
    /** Çok hızlı ardışık kaydırmalarda bile iki ayrı geçiş sayılabilsin. */
    private const val COUNT_MIN_GAP_MS = 200L
    private const val FEED_STEP_MS = 1_200L
    private const val PAGE_POLL_MS = 800L
    /** Uygulama açılışında/geri dönüşte gelen olayların sayılmaması için. */
    private const val COUNT_GRACE_MS = 900L
    private const val PAGE_POLL_GRACE_MS = 1_200L
    private const val PAGE_COUNT_MIN_GAP_MS = 400L
    private const val MAX_SCAN_NODES = 220
    private const val MAX_SCAN_DEPTH = 14
    /** Sallama kartında "hangi uygulama" bağlamını ne kadar süre koruyalım. */
    private const val CONTEXT_TTL_MS = 15 * 60 * 1000L
    private val PAGE_CLASS_HINTS = listOf(
      "viewpager", "pager", "reel", "clip", "short", "story", "pageable",
    )

    @Volatile
    private var instance: GuardianAccessibilityService? = null

    /** Servis süreci canlı mı? İzin sorgusu için en güvenilir işaret. */
    fun isRunning(): Boolean = instance != null

    /** Servis döngüsünün son çalıştığı an; "çalışıyor mu" sorusunun canlı kanıtı. */
    @Volatile
    private var lastBeatMs: Long = 0L

    fun lastHeartbeatMs(): Long = lastBeatMs

    /** Servis listede açık görünse de süreç ölmüş olabilir; bu ayrımı yapabilmek için. */
    fun isHealthy(maxIdleMs: Long = 5_000L): Boolean {
      val beat = lastBeatMs
      return instance != null && beat > 0L && System.currentTimeMillis() - beat <= maxIdleMs
    }

    fun refreshShakeState() {
      instance?.syncShakeState()
    }

    /** Erişilebilirlik servisi hem süreç hem sistem ayarı olarak etkin mi? */
    fun isEnabled(context: Context): Boolean {
      if (isRunning()) return true
      val component = android.content.ComponentName(context, GuardianAccessibilityService::class.java)
      val am = context.getSystemService(Context.ACCESSIBILITY_SERVICE)
        as? android.view.accessibility.AccessibilityManager
      val listed = am?.getEnabledAccessibilityServiceList(
        android.accessibilityservice.AccessibilityServiceInfo.FEEDBACK_ALL_MASK,
      )?.any { info ->
        val svc = info.resolveInfo?.serviceInfo ?: return@any false
        svc.packageName == context.packageName &&
          (svc.name == GuardianAccessibilityService::class.java.name ||
            svc.name.endsWith(".GuardianAccessibilityService"))
      }
      if (listed == true) return true
      val expectedFull = component.flattenToString()
      val expectedShort = component.flattenToShortString()
      val enabled = android.provider.Settings.Secure.getString(
        context.contentResolver,
        android.provider.Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
      ) ?: return false
      return enabled.split(':').any { entry ->
        entry.equals(expectedFull, ignoreCase = true) ||
          entry.equals(expectedShort, ignoreCase = true) ||
          (entry.contains(context.packageName, ignoreCase = true) &&
            entry.contains("GuardianAccessibilityService", ignoreCase = true))
      }
    }

    /** Reels motorunun canlı tanılaması; servis kapalıysa null. */
    fun reelsDiagnostics(): ReelsDetectionEngine.Diagnostics? =
      instance?.reelsEngine?.diagnostics()
  }
}
