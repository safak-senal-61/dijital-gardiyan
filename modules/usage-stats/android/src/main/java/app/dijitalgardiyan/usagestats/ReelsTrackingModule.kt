package app.dijitalgardiyan.usagestats

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import app.dijitalgardiyan.usagestats.reels.LimitEnforcementService
import app.dijitalgardiyan.usagestats.reels.ReelsCounter
import app.dijitalgardiyan.usagestats.reels.ReelsDailyStats
import app.dijitalgardiyan.usagestats.reels.ReelsDate
import app.dijitalgardiyan.usagestats.reels.ReelsDetectionConfig
import app.dijitalgardiyan.usagestats.reels.ReelsDetectionEngine
import app.dijitalgardiyan.usagestats.reels.ReelsLimitDecision
import app.dijitalgardiyan.usagestats.reels.ReelsRepository
import app.dijitalgardiyan.usagestats.reels.ReelsSettings
import app.dijitalgardiyan.usagestats.reels.ReelsSettingsStore
import app.dijitalgardiyan.usagestats.reels.ReelsTrackingEvents
import org.json.JSONObject

/**
 * Instagram Reels izleme/kilit köprüsü.
 *
 * Tespit tamamen native erişilebilirlik servisinde çalışır; React Native
 * kapalıyken de sayaç ve limit uygulanır. Bu modül yalnızca ayar, özet ve
 * tanılama okuma/yazma ile olay iletimi sağlar. Ekran içeriği, mesaj veya
 * video verisi hiçbir metoda girmez.
 *
 * Günlük sayaç gece yarısı sıfırlanmaz: her gün ayrı satırdır. "Bugün" görünümü
 * yeni günün satırını gösterir; geçmiş satırlar korunur.
 */
class ReelsTrackingModule : Module() {

  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context yok" }

  private val mainHandler = Handler(Looper.getMainLooper())
  private val config = ReelsDetectionConfig()

  override fun definition() = ModuleDefinition {
    Name("ReelsTracking")

    Events("onReelsCount", "onReelsState")

    OnCreate {
      ReelsTrackingEvents.listener = { name, payload ->
        // Erişilebilirlik servisi kendi iş parçacığından yayınlar; Expo
        // olaylarını ana iş parçacığına taşıyoruz.
        mainHandler.post {
          runCatching { this@ReelsTrackingModule.sendEvent(name, payload) }
        }
      }
    }

    OnDestroy {
      ReelsTrackingEvents.listener = null
    }

    /** Yalnızca ayarlar; panelin ilk açılışında hafif sorgu. */
    AsyncFunction("getReelsSettings") {
      settingsMap(ReelsSettingsStore.load(context))
    }

    /**
     * Kısmi ayar güncellemesi. JSON alanları verilmeyen değerler korunur.
     * Değerler `ReelsSettings.sanitized()` ile sınırlandırılır.
     */
    AsyncFunction("setReelsSettings") { settingsJson: String ->
      val current = ReelsSettingsStore.load(context)
      val obj = runCatching { JSONObject(settingsJson) }
        .getOrElse { throw IllegalArgumentException("Reels ayarları geçerli JSON değil") }
      val weekdays = mutableMapOf<Int, Int>()
      obj.optJSONObject("weekdayLimits")?.let { map ->
        val keys = map.keys()
        while (keys.hasNext()) {
          val key = keys.next()
          val day = key.toIntOrNull() ?: continue
          if (day in 1..7) weekdays[day] = map.optInt(key, current.limitForWeekday(day))
        }
      }
      val next = current.copy(
        trackingEnabled = obj.optBoolean("trackingEnabled", current.trackingEnabled),
        enforcementEnabled = obj.optBoolean("enforcementEnabled", current.enforcementEnabled),
        dailyLimit = obj.optInt("dailyLimit", current.dailyLimit),
        breakMinutes = obj.optInt("breakMinutes", current.breakMinutes),
        warningThresholdPercent = obj.optInt("warningThresholdPercent", current.warningThresholdPercent),
        weekdayLimits = if (obj.has("weekdayLimits")) weekdays else current.weekdayLimits,
      )
      settingsMap(ReelsSettingsStore.save(context, next))
    }

    /** Hızlı aç/kapat; tam ayar paneliyle aynı depoyu kullanır. */
    AsyncFunction("setReelsTrackingEnabled") { enabled: Boolean ->
      settingsMap(ReelsSettingsStore.update(context) { it.copy(trackingEnabled = enabled) })
    }

    AsyncFunction("setReelsEnforcementEnabled") { enabled: Boolean ->
      settingsMap(ReelsSettingsStore.update(context) { it.copy(enforcementEnabled = enabled) })
    }

    /** Bugünün sayaçları ve anlık limit kararı. */
    AsyncFunction("getReelsToday") {
      val now = System.currentTimeMillis()
      val settings = ReelsSettingsStore.load(context)
      val daily = runCatching { ReelsCounter.daily(context, now) }.getOrDefault(ReelsDailyStats(ReelsDate.key(now)))
      mapOf(
        "date" to daily.date,
        "totalReels" to daily.totalReels,
        "instagramDurationMs" to daily.instagramDurationMs,
        "reelsDurationMs" to daily.reelsDurationMs,
        "sessionCount" to daily.sessionCount,
        "settings" to settingsMap(settings),
        "decision" to decisionMap(LimitEnforcementService.snapshot(context, now)),
        "diagnostics" to diagnosticsMap(GuardianAccessibilityService.reelsDiagnostics()),
      )
    }

    /**
     * Panelin tek sorguda ihtiyaç duyduğu her şey. Ağır geçmiş sorgusu ayrı
     * tutulur; burada son 7 gün ve bugünün oturumları yeterlidir.
     */
    AsyncFunction("getReelsDashboard") {
      val now = System.currentTimeMillis()
      val settings = ReelsSettingsStore.load(context)
      val daily = runCatching { ReelsCounter.daily(context, now) }.getOrDefault(ReelsDailyStats(ReelsDate.key(now)))
      val weekly = runCatching { ReelsCounter.weekly(context, now) }.getOrNull()
      val monthly = runCatching { ReelsCounter.monthly(context, now) }.getOrNull()
      mapOf(
        "today" to mapOf(
          "date" to daily.date,
          "totalReels" to daily.totalReels,
          "instagramDurationMs" to daily.instagramDurationMs,
          "reelsDurationMs" to daily.reelsDurationMs,
          "sessionCount" to daily.sessionCount,
        ),
        "settings" to settingsMap(settings),
        "decision" to decisionMap(LimitEnforcementService.snapshot(context, now)),
        "diagnostics" to diagnosticsMap(GuardianAccessibilityService.reelsDiagnostics()),
        "weekly" to weekly?.let { week ->
          mapOf(
            "totalReels" to week.totalReels,
            "totalReelsDurationMs" to week.totalReelsDurationMs,
            "totalSessions" to week.totalSessions,
            "dailyAverage" to week.dailyAverage,
            "days" to week.days.map { mapOf("date" to it.date, "totalReels" to it.totalReels, "reelsDurationMs" to it.reelsDurationMs) },
          )
        },
        "monthly" to monthly?.let { month ->
          mapOf(
            "month" to month.month,
            "totalReels" to month.totalReels,
            "totalReelsDurationMs" to month.totalReelsDurationMs,
            "totalSessions" to month.totalSessions,
            "activeDays" to month.activeDays,
          )
        },
        "sessions" to runCatching {
          ReelsRepository.sessions(context, daily.date).map { session ->
            mapOf(
              "id" to session.id,
              "startMs" to session.startMs,
              "endMs" to session.endMs,
              "reelsCount" to session.reelsCount,
              "durationMs" to session.durationMs,
            )
          }
        }.getOrDefault(emptyList<Map<String, Any?>>()),
        "permissions" to permissionsMap(),
      )
    }

    AsyncFunction("getReelsHistory") { days: Int ->
      val now = System.currentTimeMillis()
      ReelsCounter.history(context, days.coerceIn(1, 365), now).map {
        mapOf("date" to it.date, "totalReels" to it.totalReels, "reelsDurationMs" to it.reelsDurationMs)
      }
    }

    AsyncFunction("getReelsDiagnostics") {
      diagnosticsMap(GuardianAccessibilityService.reelsDiagnostics())
    }

    /** Teşhis kaydı yalnızca olay türü/güven/sonuç içerir; içerik içermez. */
    AsyncFunction("getReelsDetectionLog") { limit: Int ->
      ReelsCounter.recentDetections(context, limit.coerceIn(1, 100)).map {
        mapOf(
          "id" to it.id,
          "timestampMs" to it.timestampMs,
          "eventType" to it.eventType,
          "confidence" to it.confidence,
          "result" to it.result,
        )
      }
    }

    /**
     * Bugünün Reels sayacını sıfırlar; geçmiş günler ve haftalık/aylık toplamlar
     * korunur. Kullanıcı eylemi olmadan çağrılmamalıdır.
     */
    AsyncFunction("resetReelsToday") {
      ReelsCounter.resetToday(context)
      val now = System.currentTimeMillis()
      val daily = ReelsCounter.daily(context, now)
      mapOf("date" to daily.date, "totalReels" to daily.totalReels)
    }

    AsyncFunction("getReelsPermissionStatus") {
      permissionsMap()
    }

    AsyncFunction("openReelsAccessibilitySettings") {
      openAccessibilitySettings()
    }

    AsyncFunction("openReelsNotificationSettings") {
      val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
          putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
        }
      } else {
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
          data = android.net.Uri.parse("package:${context.packageName}")
        }
      }
      launchFirst(intent, Intent(Settings.ACTION_SETTINGS))
    }
  }

  private fun settingsMap(settings: ReelsSettings): Map<String, Any?> = mapOf(
    "trackingEnabled" to settings.trackingEnabled,
    "enforcementEnabled" to settings.enforcementEnabled,
    "dailyLimit" to settings.dailyLimit,
    "breakMinutes" to settings.breakMinutes,
    "warningThresholdPercent" to settings.warningThresholdPercent,
    "weekdayLimits" to settings.weekdayLimits.mapKeys { it.key.toString() },
  )

  private fun decisionMap(decision: ReelsLimitDecision): Map<String, Any?> = mapOf(
    "limit" to decision.limit,
    "consumed" to decision.consumed,
    "remaining" to decision.remaining,
    "percent" to decision.percent,
    "warning" to decision.warning,
    "reached" to decision.reached,
    "blocked" to decision.blocked,
    "breakEndMs" to decision.breakEndMs,
    "breakMinutes" to decision.breakMinutes,
    "releasedForToday" to decision.releasedForToday,
    "reason" to decision.reason,
  )

  private fun diagnosticsMap(diagnostics: ReelsDetectionEngine.Diagnostics?): Map<String, Any?> {
    if (diagnostics == null) {
      return mapOf(
        "available" to false,
        "serviceRunning" to GuardianAccessibilityService.isRunning(),
        "inReels" to false,
        "screenConfidence" to 0.0,
        "state" to "service_not_running",
        "lastReason" to "",
        "lastObservationAtMs" to 0L,
        "lastCountAtMs" to 0L,
        "lastCountedIndex" to -1,
        "pagerIndex" to null,
        "observationAgeMs" to -1L,
      )
    }
    return mapOf(
      "available" to true,
      "serviceRunning" to GuardianAccessibilityService.isRunning(),
      "inReels" to diagnostics.inReels,
      "screenConfidence" to diagnostics.screenConfidence,
      "state" to diagnostics.state,
      "lastReason" to diagnostics.lastReason,
      "lastObservationAtMs" to diagnostics.lastObservationAtMs,
      "lastCountAtMs" to diagnostics.lastCountAtMs,
      "lastCountedIndex" to diagnostics.lastCountedIndex,
      "pagerIndex" to diagnostics.pagerIndex,
      "observationAgeMs" to diagnostics.observationAgeMs,
    )
  }

  private fun permissionsMap(): Map<String, Any?> {
    val pm = context.getSystemService(Context.POWER_SERVICE) as? android.os.PowerManager
    val beat = GuardianAccessibilityService.lastHeartbeatMs()
    val instagramVisible = runCatching {
      context.packageManager.getLaunchIntentForPackage(config.instagramPackage) != null
    }.getOrDefault(false)
    return mapOf(
      "accessibilityEnabled" to GuardianAccessibilityService.isEnabled(context),
      "serviceRunning" to GuardianAccessibilityService.isRunning(),
      "serviceHealthy" to GuardianAccessibilityService.isHealthy(),
      "lastHeartbeatMs" to beat,
      "heartbeatAgeMs" to if (beat > 0L) System.currentTimeMillis() - beat else -1L,
      "notificationsAllowed" to notificationsAllowed(),
      "batteryUnrestricted" to (pm?.isIgnoringBatteryOptimizations(context.packageName) == true),
      "instagramInstalled" to instagramVisible,
      "trackingEnabled" to ReelsSettingsStore.load(context).trackingEnabled,
      "enforcementEnabled" to ReelsSettingsStore.load(context).enforcementEnabled,
      "instagramPackage" to config.instagramPackage,
      "sdkInt" to Build.VERSION.SDK_INT,
    )
  }

  private fun notificationsAllowed(): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
    return context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) ==
      android.content.pm.PackageManager.PERMISSION_GRANTED
  }

  private fun openAccessibilitySettings() {
    val flat = ComponentName(context, GuardianAccessibilityService::class.java).flattenToString()
    val args = android.os.Bundle().apply { putString(":settings:fragment_args_key", flat) }
    val direct = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
      putExtra(":settings:fragment_args_key", flat)
      putExtra(":settings:show_fragment_args", args)
    }
    launchFirst(direct, Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS), Intent(Settings.ACTION_SETTINGS))
  }

  private fun launchFirst(vararg intents: Intent) {
    for (intent in intents) {
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      if (runCatching { context.startActivity(intent) }.isSuccess) return
    }
  }
}
