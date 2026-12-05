package app.dijitalgardiyan.usagestats.reels

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.os.Build
import app.dijitalgardiyan.usagestats.BlockOverlayActivity

/**
 * Reels limiti dolduğunda native tarafta molayı başlatan ve tam ekran
 * `BlockOverlayActivity`'yi açan uygulama katmanı.
 *
 * Ayrı bir SYSTEM_ALERT_WINDOW katmanı kullanılmaz: erişilebilirlik servisi
 * ön plandaki Instagram üzerinde tam ekran etkinlik açabildiği için "diğer
 * uygulamaların üzerinde göster" izni gerekmez. Etkinlik tek örnektir ve
 * yalnızca Instagram hedeflenir; arama/acil durum uygulamalarına dokunulmaz.
 */
object LimitEnforcementService {

  private var lastShownAtMs = 0L
  private var lastShownPkg: String? = null

  data class Result(
    val shown: Boolean,
    val decision: ReelsLimitDecision,
    val reason: String,
  )

  /**
   * Instagram ön plandayken çağrılır. Limit dolmuşsa molayı başlatır ve
   * gösterir; tekrar tekrar etkinlik açmaz.
   */
  @Synchronized
  fun maybeEnforce(
    context: Context,
    packageName: String,
    displayName: String,
    nowMs: Long = System.currentTimeMillis(),
  ): Result? {
    val settings = ReelsSettingsStore.load(context)
    if (packageName != ReelsDetectionConfig().instagramPackage) return null
    if (!settings.trackingEnabled || !settings.enforcementEnabled) return null

    val today = ReelsDate.key(nowMs)
    val weekday = ReelsDate.isoWeekday(nowMs)
    val count = ReelsCounter.daily(context, nowMs).totalReels
    val state = ReelsSettingsStore.state(context)
    var decision = ReelsLimitEvaluator.evaluate(settings, state, today, weekday, count, nowMs)

    // Mola bittiyse o gün için serbest bırak. Kullanıcı Instagram'da kalabilir;
    // gece yarısı yeni günle birlikte limit yeniden uygulanır.
    if (decision.reason == "break_finished") {
      ReelsSettingsStore.releaseForToday(context, today)
      ReelsRepository.log(context, "break_end", 0.0, "released", nowMs)
      return Result(shown = false, decision = decision, reason = decision.reason)
    }

    if (decision.warning && state.warnedDate != today) {
      ReelsSettingsStore.markWarned(context, today)
      notifyWarning(context, count, decision.limit)
      ReelsRepository.log(context, "warning", 0.0, "${count}/${decision.limit}", nowMs)
    }

    if (decision.reached && decision.reason == "limit_reached" && !decision.blocked) {
      val breakEnd = nowMs + settings.breakMinutes * 60_000L
      ReelsSettingsStore.startBreak(context, today, breakEnd)
      ReelsRepository.log(context, "limit", 0.0, "break_started", nowMs)
      decision = ReelsLimitEvaluator.evaluate(
        settings,
        ReelsSettingsStore.state(context),
        today,
        weekday,
        count,
        nowMs,
      )
      decision = decision.copy(blocked = true, breakEndMs = breakEnd, reason = "break_active")
    }

    if (!decision.blocked) return Result(shown = false, decision = decision, reason = decision.reason)

    if (BlockOverlayActivity.isVisible) {
      return Result(shown = false, decision = decision, reason = "already_visible")
    }
    if (lastShownPkg == packageName && nowMs - lastShownAtMs < 1_500L) {
      return Result(shown = false, decision = decision, reason = "debounced")
    }

    lastShownPkg = packageName
    lastShownAtMs = nowMs
    val intent = Intent(context, BlockOverlayActivity::class.java).apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      putExtra(BlockOverlayActivity.EXTRA_PACKAGE_NAME, packageName)
      putExtra(BlockOverlayActivity.EXTRA_DISPLAY_NAME, displayName.ifBlank { "Instagram" })
      putExtra(BlockOverlayActivity.EXTRA_REASON, BlockOverlayActivity.REASON_REELS_LIMIT)
      putExtra(BlockOverlayActivity.EXTRA_END_MS, decision.breakEndMs)
      putExtra(BlockOverlayActivity.EXTRA_REELS_COUNT, count)
      putExtra(BlockOverlayActivity.EXTRA_REELS_LIMIT, decision.limit)
      putExtra(BlockOverlayActivity.EXTRA_BREAK_MINUTES, settings.breakMinutes)
    }
    val shown = runCatching { context.startActivity(intent) }.isSuccess
    return Result(shown = shown, decision = decision, reason = if (shown) "shown" else "launch_failed")
  }

  /** UI paneli için aynı kararı yan etkisiz okur. */
  fun snapshot(context: Context, nowMs: Long = System.currentTimeMillis()): ReelsLimitDecision {
    val settings = ReelsSettingsStore.load(context)
    val today = ReelsDate.key(nowMs)
    val count = ReelsCounter.daily(context, nowMs).totalReels
    return ReelsLimitEvaluator.evaluate(
      settings,
      ReelsSettingsStore.state(context),
      today,
      ReelsDate.isoWeekday(nowMs),
      count,
      nowMs,
    )
  }

  private fun notifyWarning(context: Context, count: Int, limit: Int) {
    runCatching {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
        context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) !=
        android.content.pm.PackageManager.PERMISSION_GRANTED
      ) {
        return
      }
      val mgr = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        mgr.createNotificationChannel(
          NotificationChannel(
            CHANNEL_ID,
            "Reels limiti",
            NotificationManager.IMPORTANCE_DEFAULT,
          ).apply { description = "Instagram Reels günlük limit uyarıları" },
        )
      }
      val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        Notification.Builder(context, CHANNEL_ID)
      } else {
        @Suppress("DEPRECATION")
        Notification.Builder(context)
      }
      mgr.notify(
        NOTIFICATION_ID,
        builder
          .setContentTitle("Reels limitine yaklaştın")
          .setContentText("Bugün $count/$limit Reels. Kalan: ${(limit - count).coerceAtLeast(0)}")
          .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
          .setAutoCancel(true)
          .build(),
      )
    }
  }

  private const val CHANNEL_ID = "dijital_gardiyan_reels_limits"
  private const val NOTIFICATION_ID = 4121
}
