package app.dijitalgardiyan.usagestats.reels

import android.content.Context
import app.dijitalgardiyan.usagestats.UsageSnapshot

/**
 * Reels sayaçları ve günlük/haftalık/aylık özetler.
 *
 * Günlük sınır gece yarısı ayrı bir işle gerektirmez: her gün kendi tarih
 * anahtarına yazılır, geçmiş satırlar korunur. Saat dilimi değişse bile yeni
 * yerel güne göre yeni satır açılır.
 */
object ReelsCounter {

  fun daily(context: Context, nowMs: Long = System.currentTimeMillis()): ReelsDailyStats =
    ReelsRepository.daily(context, nowMs)

  fun weekly(context: Context, nowMs: Long = System.currentTimeMillis()): ReelsWeeklyStats =
    ReelsRepository.weekly(context, nowMs)

  fun monthly(context: Context, nowMs: Long = System.currentTimeMillis()): ReelsMonthlyStats =
    ReelsRepository.monthly(context, nowMs)

  fun history(context: Context, days: Int = 30, nowMs: Long = System.currentTimeMillis()): List<ReelsDailyPoint> =
    ReelsRepository.history(context, days, nowMs)

  fun sessions(context: Context, nowMs: Long = System.currentTimeMillis()): List<ReelsSession> =
    ReelsRepository.sessions(context, ReelsDate.key(nowMs))

  /**
   * Yalnızca ReelsDetectionEngine yüksek/doğrulanmış güvenle sayım verdiğinde
   * çağrılır. İzleme kapalıysa veri yazılmaz.
   */
  fun recordConfirmedReel(
    context: Context,
    nowMs: Long,
    confidence: Double,
    reason: String,
  ): ReelsDailyStats? {
    val settings = ReelsSettingsStore.load(context)
    if (!settings.trackingEnabled) return null
    val stats = ReelsRepository.recordReel(context, nowMs)
    ReelsSessionManager.onReel(context, nowMs)
    ReelsRepository.log(context, "count", confidence, reason, nowMs)
    ReelsTrackingEvents.emitReelsCounted(
      totalToday = stats.totalReels,
      confidence = confidence,
      reason = reason,
    )
    return stats
  }

  fun tickSession(context: Context, inReels: Boolean, nowMs: Long = System.currentTimeMillis()) {
    ReelsSessionManager.onReelsActive(context, inReels, nowMs)
  }

  fun endSession(context: Context, nowMs: Long = System.currentTimeMillis()) {
    ReelsSessionManager.end(context, nowMs)
  }

  /** Instagram kullanım süresini sistemin kullanım kaydından günlük satıra işler. */
  fun syncInstagramUsage(context: Context, nowMs: Long = System.currentTimeMillis()): ReelsDailyStats {
    val today = ReelsDate.key(nowMs)
    val seconds = runCatching {
      UsageSnapshot.todayMap(context)[ReelsDetectionConfig().instagramPackage] ?: 0L
    }.getOrDefault(0L)
    ReelsRepository.dao(context).setInstagramDuration(today, seconds * 1_000L, nowMs)
    return ReelsRepository.daily(context, nowMs)
  }

  fun resetToday(context: Context, nowMs: Long = System.currentTimeMillis()) {
    ReelsSessionManager.end(context, nowMs)
    ReelsRepository.resetToday(context, nowMs)
    ReelsSettingsStore.clearDailyState(context)
    ReelsRepository.log(context, "reset", 0.0, "manual_reset", nowMs)
  }

  fun recentDetections(context: Context, limit: Int = 20): List<ReelsDetectionLog> =
    ReelsRepository.dao(context).recentLogs(limit)
}
