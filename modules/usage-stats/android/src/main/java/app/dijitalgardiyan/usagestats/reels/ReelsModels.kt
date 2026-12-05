package app.dijitalgardiyan.usagestats.reels

/** Günlük Reels özeti. `date` yerel saat dilimine göre YYYY-MM-DD'dir. */
data class ReelsDailyStats(
  val date: String,
  val totalReels: Int = 0,
  val instagramDurationMs: Long = 0L,
  val reelsDurationMs: Long = 0L,
  val sessionCount: Int = 0,
  val createdAtMs: Long = 0L,
  val updatedAtMs: Long = 0L,
)

data class ReelsSession(
  val id: Long,
  val date: String,
  val startMs: Long,
  val endMs: Long,
  val reelsCount: Int,
  val durationMs: Long,
)

data class ReelsDetectionLog(
  val id: Long,
  val timestampMs: Long,
  val eventType: String,
  val confidence: Double,
  val result: String,
)

data class ReelsDailyPoint(
  val date: String,
  val totalReels: Int,
  val reelsDurationMs: Long,
)

data class ReelsWeeklyStats(
  val days: List<ReelsDailyPoint>,
  val totalReels: Int,
  val totalReelsDurationMs: Long,
  val totalSessions: Int,
  val dailyAverage: Double,
)

data class ReelsMonthlyStats(
  val month: String,
  val totalReels: Int,
  val totalReelsDurationMs: Long,
  val totalSessions: Int,
  val activeDays: Int,
)

data class ReelsSettings(
  val trackingEnabled: Boolean = true,
  val enforcementEnabled: Boolean = false,
  val dailyLimit: Int = 30,
  val breakMinutes: Int = 5,
  val warningThresholdPercent: Int = 80,
  /** ISO gün (1=Pazartesi .. 7=Pazar) için genel limitten farklı limit. */
  val weekdayLimits: Map<Int, Int> = emptyMap(),
) {
  fun limitForWeekday(isoWeekday: Int): Int =
    (weekdayLimits[isoWeekday] ?: dailyLimit).coerceIn(0, 2_000)

  fun sanitized(): ReelsSettings = copy(
    dailyLimit = dailyLimit.coerceIn(0, 2_000),
    breakMinutes = breakMinutes.coerceIn(1, 180),
    warningThresholdPercent = warningThresholdPercent.coerceIn(10, 100),
    weekdayLimits = weekdayLimits
      .filterKeys { it in 1..7 }
      .mapValues { (_, value) -> value.coerceIn(0, 2_000) },
  )
}

/** Limit değerlendirmesinin saf sonucu; UI ve native kilit aynı kararı kullanır. */
data class ReelsLimitDecision(
  val limit: Int,
  val consumed: Int,
  val remaining: Int,
  val percent: Int,
  val warning: Boolean,
  val reached: Boolean,
  val blocked: Boolean,
  val breakEndMs: Long,
  val breakMinutes: Int,
  val releasedForToday: Boolean,
  val reason: String,
)
