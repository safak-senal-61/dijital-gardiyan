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
import java.util.TimeZone

/**
 * Ön plandaki uygulamanın paket adını `TYPE_WINDOW_STATE_CHANGED` olayından okur,
 * sosyal medya kaydırmalarını `TYPE_VIEW_SCROLLED` üzerinden paket bazında sayar
 * ve telefon sallandığında üst özet kartını (`TopPeekOverlay`) gösterir.
 *
 * `canRetrieveWindowContent=false` olduğu için ekran içeriğini kesinlikle okumaz.
 */
class GuardianAccessibilityService : AccessibilityService() {

  private var lastBlockedPkg: String? = null
  private var lastBlockedAtMs: Long = 0L
  private var currentForegroundPkg: String? = null
  private var lastEventAtMs: Long = 0L
  private var lastTickAtMs: Long = 0L
  private var lastReconcileAtMs: Long = 0L
  private var lastUsageRefreshAtMs: Long = 0L
  private var usageMap: Map<String, Long> = emptyMap()
  private var ticking = false

  private val handler = Handler(Looper.getMainLooper())
  private lateinit var overlay: TopPeekOverlay
  private lateinit var shakeDetector: ShakeDetector

  private val tick = object : Runnable {
    override fun run() {
      ticking = true
      lastBeatMs = System.currentTimeMillis()
      runCatching { enforce() }
      if (isScreenOn()) handler.postDelayed(this, 1_000L) else ticking = false
    }
  }

  private val screenReceiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      when (intent?.action) {
        Intent.ACTION_SCREEN_ON, Intent.ACTION_USER_PRESENT -> {
          syncShakeState()
          startTicking()
        }
        Intent.ACTION_SCREEN_OFF -> {
          shakeDetector.stop()
          overlay.dismiss()
          handler.removeCallbacks(tick)
          ticking = false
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
  }

  override fun onDestroy() {
    if (instance === this) instance = null
    handler.removeCallbacks(tick)
    runCatching { unregisterReceiver(screenReceiver) }
    if (::shakeDetector.isInitialized) shakeDetector.stop()
    if (::overlay.isInitialized) overlay.dismiss()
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
    }
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (event == null) return
    val pkg = event.packageName?.toString() ?: return

    if (event.eventType == AccessibilityEvent.TYPE_VIEW_SCROLLED) {
      countScroll(event, pkg)
      return
    }

    // Reels/TikTok akışı çoğu cihazda yalnızca içerik değişimi olarak bildirilir;
    // kaydırma deltası hiç gelmez. Bu yüzden tam ekran akışlarda içerik
    // değişimini de tek bir "video geçişi" olarak sayıyoruz (histerezisli).
    if (event.eventType == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED) {
      countFeedChange(event, pkg)
      return
    }

    if (event.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
    if (isIgnoredWindowPackage(pkg)) return

    lastEventAtMs = System.currentTimeMillis()
    if (pkg != currentForegroundPkg) {
      currentForegroundPkg = pkg
      scrollAccumPx = 0
      // Sadece uygulamaya girişler sayılır; uygulama içi pencere/diyalog değişimleri sayılmaz.
      SocialStatsStore.recordTransition(this, pkg)
    }
    startTicking()
    runCatching { enforce() }
  }

  private var scrollPkg: String? = null
  private var scrollAccumPx = 0
  private var lastIndexScrollAtMs = 0L
  private var lastScrollEventAtMs = 0L
  private var lastFeedCountAtMs = 0L

  /**
   * Yalnızca ekran açıkken, ön plandaki sosyal medya uygulamasında ve gerçek bir kaydırma
   * olduğunda sayar.
   *
   * Eski sürüm yalnızca `scrollDeltaY >= 1200` birikimini sayıyordu; Reels/Shorts gibi
   * tam ekran akışlarda Android çoğu zaman `scrollDeltaY = 0` gönderdiği için sayaç
   * rastgele artıyordu. Artık üç sinyal birlikte değerlendiriliyor:
   *  - piksel birikimi (delta raporlandığında),
   *  - akıştaki öğe indeksi değişimi,
   *  - delta hiç gelmediğinde jest başlangıcı (ardışık olaylar tek jest sayılır).
   */
  private fun countScroll(event: AccessibilityEvent, pkg: String) {
    if (!SocialStatsStore.isSocialApp(pkg)) return
    if (pkg != currentForegroundPkg || !isScreenOn()) return
    val now = System.currentTimeMillis()
    if (scrollPkg != pkg) {
      scrollPkg = pkg
      scrollAccumPx = 0
      lastScrollEventAtMs = 0L
    }
    val gap = now - lastScrollEventAtMs
    lastScrollEventAtMs = now

    val dy = if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.P) Math.abs(event.scrollDeltaY) else 0
    val itemChanged = event.fromIndex >= 0 && event.toIndex >= 0 && event.fromIndex != event.toIndex

    if (itemChanged && now - lastIndexScrollAtMs > 600L) {
      lastIndexScrollAtMs = now
      scrollAccumPx = 0
      SocialStatsStore.recordScroll(this, pkg, now)
      return
    }

    if (dy > 0) {
      scrollAccumPx += dy
      if (scrollAccumPx >= SCROLL_STEP_PX) {
        scrollAccumPx = 0
        SocialStatsStore.recordScroll(this, pkg, now)
      } else if (gap > GESTURE_GAP_MS && scrollAccumPx >= MIN_SWIPE_PX) {
        // Jest bitti: biriken mesafe gerçek bir kaydırmaysa say ve sıfırla.
        scrollAccumPx = 0
        SocialStatsStore.recordScroll(this, pkg, now)
      }
      return
    }

    // Delta raporlanmıyor: her yeni jest (olaylar arasında duraklama) bir kaydırma sayılır.
    if (gap > GESTURE_GAP_MS) {
      SocialStatsStore.recordScroll(this, pkg, now)
    }
  }

  /**
   * Tam ekran dikey akışlarda (Reels, Shorts, TikTok) içerik değişimini sayar.
   *
   * Instagram Reels bir `ViewPager2` içinde çalışır ve kaydırma sırasında çoğu
   * cihazda `TYPE_VIEW_SCROLLED` hiç gönderilmez; yalnızca içerik değişimi
   * gelir. Bu yüzden akış benzeri bir görünümden gelen içerik değişimi, kısa
   * bir histerezisle tek video geçişi olarak sayılır.
   */
  private fun countFeedChange(event: AccessibilityEvent, pkg: String) {
    if (!SocialStatsStore.isSocialApp(pkg)) return
    if (pkg != currentForegroundPkg || !isScreenOn()) return
    val cls = event.className?.toString().orEmpty().lowercase()
    val looksLikeFeed = FEED_CLASS_HINTS.any { cls.contains(it) }
    if (!looksLikeFeed) return
    val now = System.currentTimeMillis()
    if (now - lastFeedCountAtMs < FEED_STEP_MS) return
    lastFeedCountAtMs = now
    scrollAccumPx = 0
    SocialStatsStore.recordScroll(this, pkg, now)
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
      if (!decision.blocked) return
      decisionReason = decision.reason?.name ?: ""
      if (decision.reason == LimitEvaluator.BlockReason.FOCUS) endMs = focus.endEpochMs
    }

    if (pkg == lastBlockedPkg && (now - lastBlockedAtMs) < 1_500L) return
    lastBlockedPkg = pkg
    lastBlockedAtMs = now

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
    val hidden = UsageSnapshot.hiddenPackages(this)
    val fg = currentForegroundPkg
    // Kilit ekranı açıkken ön plandaki pencere bizim uygulamamızdır. Bu yüzden
    // "hangi uygulamanın kilidi" sorusunun cevabı son engellenen pakettedir.
    val contextPkg = when {
      fg != null && fg != packageName && fg !in hidden -> fg
      lastBlockedPkg != null && System.currentTimeMillis() - lastBlockedAtMs < CONTEXT_TTL_MS -> lastBlockedPkg
      else -> null
    }
    val usageMap = runCatching { UsageSnapshot.todayMap(this) }.getOrDefault(emptyMap())
    val limits = GuardianPolicyStore.loadLimits(this)
    val social = SocialStatsStore.snapshot(this)
    val appName = contextPkg?.let { AppLabels.resolve(this, it) } ?: "Ana Ekran"
    val isApp = contextPkg != null

    overlay.show {
      val now = System.currentTimeMillis()
      val focus = GuardianPolicyStore.loadFocusRule(this)
      val cycles = CycleEngine.load(this)
      val usedSec = contextPkg?.let { usageMap[it] ?: 0L } ?: 0L
      val totalSec = usageMap.values.sum()

      val usageLine = if (isApp) {
        "$appName · bugün ${fmtDuration(usedSec)}\nToplam ekran süresi: ${fmtDuration(totalSec)}"
      } else {
        "Bugün toplam ekran süresi: ${fmtDuration(totalSec)}"
      }

      // Kilit satırı: önce ön plandaki (veya az önce engellenen) uygulama,
      // sonra kilitli olan diğer uygulamalar. Süre her saniye güncellenir.
      val lines = mutableListOf<String>()

      fun focusRemaining(): Long? =
        if (focus.active && now < focus.endEpochMs) focus.endEpochMs - now else null

      val fgCycle = contextPkg?.let { p -> cycles.firstOrNull { it.pkg == p } }
      when {
        fgCycle != null && fgCycle.lockedUntilMs > now ->
          lines += "$appName kilitli · açılmasına ${fmtClock((fgCycle.lockedUntilMs - now) / 1000L)}"
        isApp && focusRemaining() != null && focus.blockedApps.contains(contextPkg) ->
          lines += "$appName odak kilidinde · kalan ${fmtClock(focusRemaining()!! / 1000L)}"
        isApp -> CycleEngine.describe(this, contextPkg!!, now)?.let { lines += "$appName · $it" }
          ?: run {
            val rem = LimitEvaluator.describeRemainingLock(contextPkg, now, TimeZone.getDefault(), focus, limits, usageMap)
            lines += "$appName · $rem"
          }
        else -> {
          val focusLeft = focusRemaining()
          if (focusLeft != null) lines += "Odak kilidi · kalan ${fmtClock(focusLeft / 1000L)}"
        }
      }

      if (isApp && focusRemaining() != null && !focus.blockedApps.contains(contextPkg)) {
        lines += "Odak kilidi · kalan ${fmtClock(focusRemaining()!! / 1000L)}"
      }

      cycles
        .filter { it.pkg != contextPkg && it.lockedUntilMs > now }
        .sortedBy { it.lockedUntilMs }
        .take(3)
        .forEach { cy ->
          lines += "${AppLabels.resolve(this, cy.pkg)} kilitli · açılmasına ${fmtClock((cy.lockedUntilMs - now) / 1000L)}"
        }

      val lockLine = if (lines.isEmpty()) "Aktif uygulama kilidi yok" else lines.joinToString("\n")

      val pkgSocial = contextPkg?.let { p -> social.byApp.firstOrNull { it.packageName == p } }
      val socialLine = if (pkgSocial != null) {
        "${pkgSocial.displayName}: ~${pkgSocial.scrolls} kaydırma/video · ${pkgSocial.transitions} açılış"
      } else {
        "Sosyal medya bugün: ~${social.totalScrolls} kaydırma/video · ${social.totalTransitions} açılış"
      }

      TopPeekOverlay.CardData(title = appName, usageLine = usageLine, lockLine = lockLine, socialLine = socialLine)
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
    private const val SCROLL_STEP_PX = 900
    private const val MIN_SWIPE_PX = 140
    // Jest araları: Reels'te parmak kaldırınca gelen ilk olay yeni kaydırma sayılır.
    private const val GESTURE_GAP_MS = 320L
    // İçerik değişimi tabanlı akış sayacı: aynı videoyu iki kez saymasın.
    private const val FEED_STEP_MS = 1_200L
    /** Sallama kartında "hangi uygulama" bağlamını ne kadar süre koruyalım. */
    private const val CONTEXT_TTL_MS = 15 * 60 * 1000L
    private val FEED_CLASS_HINTS = listOf(
      "reel", "clip", "pager", "recycler", "feed", "short", "video", "media", "story",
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
  }
}
