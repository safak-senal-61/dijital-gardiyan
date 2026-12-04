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
  private var usageMap: Map<String, Long> = emptyMap()
  private var ticking = false

  private val handler = Handler(Looper.getMainLooper())
  private lateinit var overlay: TopPeekOverlay
  private lateinit var shakeDetector: ShakeDetector

  private val tick = object : Runnable {
    override fun run() {
      ticking = true
      lastBeatMs = System.currentTimeMillis()
      runCatching { settleGesture() }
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

    if (event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
      val pkg = event.packageName?.toString() ?: return
      if (isIgnoredWindowPackage(pkg)) return
      lastEventAtMs = System.currentTimeMillis()
      lastFrontPkg = pkg
      lastFrontAtMs = lastEventAtMs
      if (pkg != currentForegroundPkg) {
        currentForegroundPkg = pkg
        resetGesture(pkg)
        // Sadece uygulamaya girişler sayılır; uygulama içi pencere/diyalog değişimleri sayılmaz.
        SocialStatsStore.recordTransition(this, pkg)
      }
      startTicking()
      runCatching { enforce() }
      return
    }

    // İçerik olaylarında paket adı bazı uygulamalarda boş gelir; ön plan bilgisiyle tamamlanır.
    val pkg = event.packageName?.toString() ?: currentForegroundPkg ?: return

    when (event.eventType) {
      AccessibilityEvent.TYPE_VIEW_SCROLLED -> countScroll(event, pkg)
      AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED -> countFeedChange(event, pkg)
      else -> Unit
    }
  }

  private var lastFrontPkg: String? = null
  private var lastFrontAtMs = 0L
  private var screenHeightPx = 1080

  /** Açık jest (parmak sürükleme) durumu; tek jest tek sayım kuralını korur. */
  private var feedPkg: String? = null
  private var lastScrollAtMs = 0L
  private var gestureMovePx = 0L
  private var gestureCounted = 0
  private var lastCountAtMs = 0L
  private var lastCountPkg: String? = null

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
   * Pencere olayı kaçmış olsa bile aynı paketten çok yeni bir pencere olayı varsa kabul edilir.
   */
  private fun isCountingContext(pkg: String): Boolean {
    if (!SocialStatsStore.isSocialApp(pkg)) return false
    if (!isScreenOn()) return false
    if (pkg == currentForegroundPkg) return true
    return lastFrontPkg == pkg && System.currentTimeMillis() - lastFrontAtMs < 20_000L
  }

  /**
   * Kaydırma sayacı. Üç sinyal birlikte kullanılır:
   *  - `scrollDeltaX/Y` (raporlandığında gerçek piksel mesafesi),
   *  - `fromIndex/toIndex` değişimi (liste/sayfa indeksi),
   *  - hiçbiri gelmediğinde jest süresi (bir parmak hareketi = bir geçiş).
   *
   * Tek jest içinde sayfa eşiği kaç kez aşıldıysa o kadar sayılır (en fazla 3),
   * böylece hızlı çift kaydırma iki reels olarak görünür, tek uzun kaydırma iki kez sayılmaz.
   */
  private fun countScroll(event: AccessibilityEvent, pkg: String) {
    if (!isCountingContext(pkg)) return
    val now = System.currentTimeMillis()
    if (feedPkg != pkg) resetGesture(pkg)

    val gap = if (lastScrollAtMs == 0L) Long.MAX_VALUE else now - lastScrollAtMs
    if (gap > GESTURE_IDLE_MS) {
      // Yeni jest başladı: önceki jest hareket raporlamadıysa onu tek geçiş olarak kapat.
      if (lastScrollAtMs != 0L && gestureMovePx == 0L && gestureCounted == 0) {
        gestureCounted = 1
        recordScrollCount(pkg, now)
      }
      gestureMovePx = 0L
      gestureCounted = 0
    }
    lastScrollAtMs = now

    var moved = Math.abs(event.scrollDeltaY).toLong() + Math.abs(event.scrollDeltaX).toLong()
    if (event.fromIndex >= 0 && event.toIndex > event.fromIndex) {
      val pages = (event.toIndex - event.fromIndex).toLong()
      moved = maxOf(moved, pages * pagePx())
    }
    gestureMovePx += moved

    val pages = (gestureMovePx / pagePx()).toInt().coerceAtMost(MAX_COUNTS_PER_GESTURE)
    if (pages > gestureCounted) {
      // Tek jest = tek geçiş. Uzun bir fırlatma birden fazla sayfa kaydırsa bile
      // tek parmak hareketi tek geçiş olarak sayılır; şişirme yapılmaz.
      gestureCounted = pages
      recordScrollCount(pkg, now)
    }
  }

  /**
   * Jest bittiğinde (olay akışı durduğunda) çağrılır: delta hiç raporlanmayan
   * uygulamalarda her parmak hareketi tek geçiş sayılır. Küçük dokunuşlar sayılmaz.
   */
  private fun settleGesture() {
    val pkg = feedPkg ?: return
    if (lastScrollAtMs == 0L) return
    val now = System.currentTimeMillis()
    if (now - lastScrollAtMs < GESTURE_IDLE_MS + 120L) return
    if (gestureMovePx < pagePx() / 3 && gestureCounted == 0) {
      gestureCounted = 1
      recordScrollCount(pkg, now)
    }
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
   * gelmediğinde yalnızca sayfa/viewpager sınıfından gelen içerik değişimi sayılır.
   * Akıştaki beğeni/görsel yüklemeleri sayaç şişirmesin diye sınıf süzgeci dar
   * tutulur ve en fazla 1,2 saniyede bir sayılır.
   */
  private fun countFeedChange(event: AccessibilityEvent, pkg: String) {
    if (!isCountingContext(pkg)) return
    val cls = event.className?.toString().orEmpty().lowercase()
    if (PAGE_CLASS_HINTS.none { cls.contains(it) }) return
    val now = System.currentTimeMillis()
    // Aynı geçiş hem kaydırma hem içerik olarak geldiyse iki kez sayılmasın.
    if (lastScrollAtMs != 0L && now - lastScrollAtMs < 1_200L) return
    if (lastCountPkg == pkg && now - lastCountAtMs < FEED_STEP_MS) return
    lastCountPkg = pkg
    lastCountAtMs = now
    SocialStatsStore.recordScroll(this, pkg, now)
  }

  private var currentPagePkg: String? = null
  private var lastPageIndex = -1
  private var lastPageCountAtMs = 0L

  private val pagePoller = object : Runnable {
    override fun run() {
      runCatching { pollPagerIndex() }
      handler.postDelayed(this, PAGE_POLL_MS)
    }
  }

  /**
   * Yedek sayaç: kaydırma olayı hiç gelmese bile, akıştaki kaydırılabilir kabın
   * seçili/odaklı çocuk indeksini yoklar. İndeks değiştiğinde bir video/hikâye
   * geçişi sayılır. Yalnızca yapı (sınıf, çocuk sırası) okunur; metin okunmaz.
   */
  private fun pollPagerIndex() {
    if (!isScreenOn()) return
    val pkg = currentForegroundPkg ?: return
    if (!SocialStatsStore.isSocialApp(pkg)) return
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
    val now = System.currentTimeMillis()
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

      val target = contextPkg
      val fgCycle = target?.let { p -> cycles.firstOrNull { it.pkg == p } }
      val focusLeft = focusRemaining()

      when {
        target != null && fgCycle != null && fgCycle.lockedUntilMs > now ->
          lines += "$appName kilitli · açılmasına ${fmtClock((fgCycle.lockedUntilMs - now) / 1000L)}"
        target != null && focusLeft != null && focus.blockedApps.contains(target) ->
          lines += "$appName odak kilidinde · kalan ${fmtClock(focusLeft / 1000L)}"
        target != null -> {
          val described = CycleEngine.describe(this, target, now)
          if (described != null) {
            lines += "$appName · $described"
          } else {
            val rem = LimitEvaluator.describeRemainingLock(
              target, now, TimeZone.getDefault(), focus, limits, usageMap,
            )
            lines += "$appName · $rem"
          }
        }
        focusLeft != null -> lines += "Odak kilidi · kalan ${fmtClock(focusLeft / 1000L)}"
      }

      if (target != null && focusLeft != null && !focus.blockedApps.contains(target)) {
        lines += "Odak kilidi · kalan ${fmtClock(focusLeft / 1000L)}"
      }

      cycles
        .filter { it.pkg != target && it.lockedUntilMs > now }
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
    /** Bir parmak hareketinin bittiğini anladığımız sessizlik süresi. */
    private const val GESTURE_IDLE_MS = 220L
    /** Çok hızlı ardışık kaydırmalarda bile iki ayrı geçiş sayılabilsin. */
    private const val COUNT_MIN_GAP_MS = 200L
    private const val MAX_COUNTS_PER_GESTURE = 3
    private const val FEED_STEP_MS = 1_200L
    private const val PAGE_POLL_MS = 500L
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
  }
}
