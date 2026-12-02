package app.dijitalgardiyan.usagestats

import android.accessibilityservice.AccessibilityService
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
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

  private lateinit var overlay: TopPeekOverlay
  private lateinit var shakeDetector: ShakeDetector

  private val screenReceiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      when (intent?.action) {
        Intent.ACTION_SCREEN_ON -> syncShakeState()
        Intent.ACTION_SCREEN_OFF -> {
          shakeDetector.stop()
          overlay.dismiss()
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
    }
    registerReceiver(screenReceiver, filter)
    syncShakeState()
  }

  override fun onDestroy() {
    if (instance === this) instance = null
    runCatching { unregisterReceiver(screenReceiver) }
    if (::shakeDetector.isInitialized) shakeDetector.stop()
    if (::overlay.isInitialized) overlay.dismiss()
    super.onDestroy()
  }

  fun syncShakeState() {
    if (!::shakeDetector.isInitialized) return
    val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
    val screenOn = pm?.isInteractive ?: true
    if (screenOn && GuardianPolicyStore.isShakePeekEnabled(this)) {
      shakeDetector.start()
    } else {
      shakeDetector.stop()
    }
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (event == null) return
    val pkg = event.packageName?.toString() ?: return

    if (event.eventType == AccessibilityEvent.TYPE_VIEW_SCROLLED) {
      SocialStatsStore.recordScroll(this, pkg)
      return
    }

    if (event.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
    // Bildirim paneli ve klavye pencereleri "ön plandaki uygulama" sayılmaz.
    if (pkg == "com.android.systemui" || pkg.contains("inputmethod") || pkg.contains("honeyboard") || pkg.contains("keyboard")) return

    if (pkg != currentForegroundPkg) {
      currentForegroundPkg = pkg
      SocialStatsStore.recordTransition(this, pkg)
    }

    val now = System.currentTimeMillis()
    val decision = LimitEvaluator.evaluate(
      packageName = pkg,
      ownPackageName = packageName,
      nowEpochMs = now,
      zone = TimeZone.getDefault(),
      focus = GuardianPolicyStore.loadFocusRule(this),
      limits = GuardianPolicyStore.loadLimits(this),
      todayUsageSecondsByPackage = GuardianPolicyStore.loadTodayUsageMap(this),
    )

    if (!decision.blocked) return

    // Aynı paket için çok kısa aralıkla tekrar Intent fırlatmayı önle.
    if (pkg == lastBlockedPkg && (now - lastBlockedAtMs) < 700L) return
    lastBlockedPkg = pkg
    lastBlockedAtMs = now

    val overlayIntent = Intent(this, BlockOverlayActivity::class.java).apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      putExtra(BlockOverlayActivity.EXTRA_PACKAGE_NAME, pkg)
      putExtra(BlockOverlayActivity.EXTRA_DISPLAY_NAME, decision.displayName)
      putExtra(BlockOverlayActivity.EXTRA_REASON, decision.reason?.name ?: "")
    }
    startActivity(overlayIntent)
  }

  private fun showPeekCard() {
    if (!GuardianPolicyStore.isShakePeekEnabled(this)) return
    val pkg = currentForegroundPkg.orEmpty()
    val ownPkg = packageName
    val hidden = UsageSnapshot.hiddenPackages(this)
    // Kart açıldığı anda güncel kullanım okunur (limit/odak olmasa da).
    val usageMap = runCatching { UsageSnapshot.todayMap(this) }.getOrDefault(emptyMap())
    val limits = GuardianPolicyStore.loadLimits(this)
    val social = SocialStatsStore.snapshot(this)
    val isApp = pkg.isNotBlank() && pkg != ownPkg && pkg !in hidden
    val appName = if (isApp) resolveAppName(pkg, limits) else "Ana Ekran"

    overlay.show {
      val now = System.currentTimeMillis()
      val focus = GuardianPolicyStore.loadFocusRule(this)
      val usedSec = if (isApp) (usageMap[pkg] ?: 0L) else 0L
      val totalSec = usageMap.values.sum()

      val usageLine = if (isApp) {
        "$appName · bugün ${fmtDuration(usedSec)}\nToplam ekran süresi: ${fmtDuration(totalSec)}"
      } else {
        "Bugün toplam ekran süresi: ${fmtDuration(totalSec)}"
      }

      val lockLine = when {
        focus.active && now < focus.endEpochMs -> {
          val names = focus.blockedApps.joinToString(", ") { resolveAppName(it, limits) }
          val remaining = fmtClock((focus.endEpochMs - now) / 1000L)
          if (isApp && pkg in focus.blockedApps) {
            "Bu uygulama kilitli · kalan $remaining"
          } else {
            "Kilitli: $names · kalan $remaining"
          }
        }
        isApp -> LimitEvaluator.describeRemainingLock(pkg, now, TimeZone.getDefault(), focus, limits, usageMap)
        else -> "Aktif uygulama kilidi yok"
      }

      val pkgSocial = social.byApp.firstOrNull { it.packageName == pkg }
      val socialLine = if (pkgSocial != null) {
        "${pkgSocial.displayName}: ~${pkgSocial.scrolls} kaydırma/video · ${pkgSocial.transitions} geçiş"
      } else {
        "Sosyal medya bugün: ~${social.totalScrolls} kaydırma/video · ${social.totalTransitions} geçiş"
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

  private fun resolveAppName(pkg: String, limits: List<LimitEvaluator.LimitRule>): String {
    if (pkg.isBlank()) return "Ana Ekran"
    SocialStatsStore.socialPackages[pkg]?.let { return it }
    limits.firstOrNull { it.appIdentifier == pkg }?.displayName?.takeIf { it.isNotBlank() }?.let { return it }
    return runCatching {
      val info = packageManager.getApplicationInfo(pkg, 0)
      packageManager.getApplicationLabel(info).toString()
    }.getOrDefault(pkg)
  }

  override fun onInterrupt() {
    if (::overlay.isInitialized) overlay.dismiss()
  }

  companion object {
    @Volatile
    private var instance: GuardianAccessibilityService? = null

    fun refreshShakeState() {
      instance?.syncShakeState()
    }
  }
}
