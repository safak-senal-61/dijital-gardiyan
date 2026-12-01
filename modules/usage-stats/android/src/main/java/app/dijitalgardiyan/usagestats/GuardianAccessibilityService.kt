package app.dijitalgardiyan.usagestats

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.view.accessibility.AccessibilityEvent
import java.util.TimeZone

/**
 * Ön plandaki uygulamanın paket adını `TYPE_WINDOW_STATE_CHANGED` olayından okur.
 * `canRetrieveWindowContent=false` olduğu için ekran içeriğini kesinlikle okumaz.
 */
class GuardianAccessibilityService : AccessibilityService() {

  private var lastBlockedPkg: String? = null
  private var lastBlockedAtMs: Long = 0L

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (event == null || event.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
    val pkg = event.packageName?.toString() ?: return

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

    val overlay = Intent(this, BlockOverlayActivity::class.java).apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      putExtra(BlockOverlayActivity.EXTRA_PACKAGE_NAME, pkg)
      putExtra(BlockOverlayActivity.EXTRA_DISPLAY_NAME, decision.displayName)
      putExtra(BlockOverlayActivity.EXTRA_REASON, decision.reason?.name ?: "")
    }
    startActivity(overlay)
  }

  override fun onInterrupt() {
    // Servis kesildiğinde yapılacak özel bir temizlik yok.
  }
}
