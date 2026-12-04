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
 * kilit kurallarını uygular ve telefon sallandığında üst özet kartını
 * (`TopPeekOverlay`) gösterir.
 *
 * Ekran içeriğini okumaz; `canRetrieveWindowContent=false`. Sosyal medya kaydırma
 * sayacı kaldırıldı.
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
    if (event.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
    val pkg = event.packageName?.toString() ?: return
    if (isIgnoredWindowPackage(pkg)) return

    lastEventAtMs = System.currentTimeMillis()
    if (pkg != currentForegroundPkg) {
      currentForegroundPkg = pkg
    }
    startTicking()
    runCatching { enforce() }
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

      TopPeekOverlay.CardData(title = appName, usageLine = usageLine, lockLine = lockLine)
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
    /** Sallama kartında "hangi uygulama" bağlamını ne kadar süre koruyalım. */
    private const val CONTEXT_TTL_MS = 15 * 60 * 1000L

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
