package app.dijitalgardiyan.usagestats.reels

import android.content.Context

/**
 * Reels verisine tek giriş noktası. UI, erişilebilirlik servisi ve testler aynı
 * sorguları kullanır; böylece haftalık/aylık toplamlar farklı yerlerde
 * birbirinden farklı hesaplanmaz.
 */
object ReelsRepository {

  @Volatile
  private var lastPruneAtMs = 0L

  fun dao(context: Context): ReelsDao = ReelsDao(context)

  fun daily(context: Context, nowMs: Long = System.currentTimeMillis()): ReelsDailyStats {
    val date = ReelsDate.key(nowMs)
    return dao(context).daily(date) ?: ReelsDailyStats(date = date)
  }

  fun recordReel(context: Context, nowMs: Long = System.currentTimeMillis()): ReelsDailyStats =
    dao(context).incrementReel(ReelsDate.key(nowMs), nowMs)

  fun weekly(context: Context, nowMs: Long = System.currentTimeMillis()): ReelsWeeklyStats {
    val keys = ReelsDate.lastDays(7, nowMs)
    val points = dao(context).points(keys)
    val ordered = keys.map { key -> points[key] ?: ReelsDailyPoint(key, 0, 0L) }
    val total = ordered.sumOf { it.totalReels }
    return ReelsWeeklyStats(
      days = ordered,
      totalReels = total,
      totalReelsDurationMs = ordered.sumOf { it.reelsDurationMs },
      totalSessions = dao(context).sessionCount(keys),
      dailyAverage = total / 7.0,
    )
  }

  fun monthly(context: Context, nowMs: Long = System.currentTimeMillis()): ReelsMonthlyStats {
    val month = ReelsDate.monthKey(nowMs)
    val points = dao(context).monthPoints(month)
    return ReelsMonthlyStats(
      month = month,
      totalReels = points.values.sumOf { it.totalReels },
      totalReelsDurationMs = points.values.sumOf { it.reelsDurationMs },
      totalSessions = dao(context).sessionCountForMonth(month),
      activeDays = points.values.count { it.totalReels > 0 },
    )
  }

  fun history(context: Context, days: Int = 30, nowMs: Long = System.currentTimeMillis()): List<ReelsDailyPoint> {
    val keys = ReelsDate.lastDays(days.coerceIn(1, 365), nowMs)
    val points = dao(context).points(keys)
    return keys.map { key -> points[key] ?: ReelsDailyPoint(key, 0, 0L) }
  }

  fun sessions(context: Context, date: String = ReelsDate.key(System.currentTimeMillis())): List<ReelsSession> =
    dao(context).sessions(date)

  fun resetToday(context: Context, nowMs: Long = System.currentTimeMillis()) {
    dao(context).resetDate(ReelsDate.key(nowMs), nowMs)
  }

  fun log(context: Context, eventType: String, confidence: Double, result: String, nowMs: Long = System.currentTimeMillis()) {
    val dao = dao(context)
    dao.insertLog(nowMs, eventType, confidence, result)
    // Günlük kayıt yalnızca teşhis içindir; sınırsız büyümesin. Temizlik her
    // olayda değil, en fazla dakikada bir yapılır.
    if (nowMs - lastPruneAtMs > 60_000L) {
      lastPruneAtMs = nowMs
      dao.pruneLogs(500)
    }
  }
}
