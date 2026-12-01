package app.dijitalgardiyan.usagestats

import java.util.Calendar
import java.util.TimeZone

/**
 * Ön plandaki uygulamanın o an engellenip engellenmeyeceğini değerlendiren saf mantık.
 *
 * Kurallar:
 * 1. Aktif odak oturumu (focus) içindeki engelli uygulamalar hemen kilitlenir.
 * 2. Etkin limit kuralında gün (1=Pzt .. 7=Paz) eşleşiyorsa:
 *    - Zamanlanmış pencere (scheduleStart..scheduleEnd, gece yarısını aşabilir) içindeyse kilitlenir.
 *    - Günlük kullanım süresi limite ulaştıysa kilitlenir.
 */
object LimitEvaluator {

  data class LimitRule(
    val appIdentifier: String,
    val displayName: String,
    val dailyLimitSeconds: Long,
    val scheduleStart: String?,
    val scheduleEnd: String?,
    val weekdays: List<Int>,
    val lockDuringFocus: Boolean,
    val enabled: Boolean,
  )

  data class FocusRule(
    val active: Boolean,
    val endEpochMs: Long,
    val blockedApps: Set<String>,
  )

  enum class BlockReason {
    FOCUS,
    SCHEDULE,
    DAILY_LIMIT,
  }

  data class BlockDecision(
    val blocked: Boolean,
    val reason: BlockReason? = null,
    val displayName: String = "",
  )

  private val protectedSystemPackages = setOf(
    "com.android.systemui",
    "com.android.settings",
    "com.google.android.packageinstaller",
    "com.android.packageinstaller",
  )

  fun evaluate(
    packageName: String,
    ownPackageName: String,
    nowEpochMs: Long,
    zone: TimeZone,
    focus: FocusRule,
    limits: List<LimitRule>,
    todayUsageSecondsByPackage: Map<String, Long>,
  ): BlockDecision {
    if (packageName.isBlank() || packageName == ownPackageName || packageName in protectedSystemPackages) {
      return BlockDecision(blocked = false)
    }

    val matchingRule = limits.firstOrNull { it.appIdentifier == packageName }

    if (focus.active && nowEpochMs < focus.endEpochMs && packageName in focus.blockedApps) {
      return BlockDecision(
        blocked = true,
        reason = BlockReason.FOCUS,
        displayName = matchingRule?.displayName ?: packageName,
      )
    }

    if (matchingRule == null || !matchingRule.enabled) {
      return BlockDecision(blocked = false)
    }

    val cal = Calendar.getInstance(zone).apply { timeInMillis = nowEpochMs }
    val isoWeekday = toIsoWeekday(cal.get(Calendar.DAY_OF_WEEK))
    if (matchingRule.weekdays.isNotEmpty() && isoWeekday !in matchingRule.weekdays) {
      return BlockDecision(blocked = false)
    }

    val minuteOfDay = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
    if (isInsideSchedule(minuteOfDay, matchingRule.scheduleStart, matchingRule.scheduleEnd)) {
      return BlockDecision(
        blocked = true,
        reason = BlockReason.SCHEDULE,
        displayName = matchingRule.displayName,
      )
    }

    if (matchingRule.dailyLimitSeconds > 0) {
      val usedSeconds = todayUsageSecondsByPackage[packageName] ?: 0L
      if (usedSeconds >= matchingRule.dailyLimitSeconds) {
        return BlockDecision(
          blocked = true,
          reason = BlockReason.DAILY_LIMIT,
          displayName = matchingRule.displayName,
        )
      }
    }

    return BlockDecision(blocked = false)
  }

  /** Calendar.SUNDAY..SATURDAY -> 1 (Mon) .. 7 (Sun). */
  fun toIsoWeekday(calendarDayOfWeek: Int): Int = when (calendarDayOfWeek) {
    Calendar.MONDAY -> 1
    Calendar.TUESDAY -> 2
    Calendar.WEDNESDAY -> 3
    Calendar.THURSDAY -> 4
    Calendar.FRIDAY -> 5
    Calendar.SATURDAY -> 6
    Calendar.SUNDAY -> 7
    else -> 1
  }

  fun isInsideSchedule(minuteOfDay: Int, start: String?, end: String?): Boolean {
    val startMin = parseHhMm(start) ?: return false
    val endMin = parseHhMm(end) ?: return false
    if (startMin == endMin) return false
    return if (startMin < endMin) {
      minuteOfDay in startMin until endMin
    } else {
      // Gece yarısını aşan pencere (ör. 22:00 -> 07:00)
      minuteOfDay >= startMin || minuteOfDay < endMin
    }
  }

  private fun parseHhMm(value: String?): Int? {
    if (value.isNullOrBlank()) return null
    val parts = value.trim().split(":")
    if (parts.size != 2) return null
    val hour = parts[0].toIntOrNull() ?: return null
    val minute = parts[1].toIntOrNull() ?: return null
    if (hour !in 0..23 || minute !in 0..59) return null
    return hour * 60 + minute
  }

  /**
   * Sallama özet kartı için ön plandaki uygulamanın kilitlenmesine kalan süreyi
   * veya aktif odak oturumu durumunu metin olarak döndürür.
   */
  fun describeRemainingLock(
    packageName: String,
    nowEpochMs: Long,
    zone: TimeZone,
    focus: FocusRule,
    limits: List<LimitRule>,
    todayUsageSecondsByPackage: Map<String, Long>,
  ): String {
    if (focus.active && nowEpochMs < focus.endEpochMs && packageName in focus.blockedApps) {
      val remMin = ((focus.endEpochMs - nowEpochMs) / 60_000L).coerceAtLeast(1L)
      return "Odak kilidi aktif · $remMin dk kaldı"
    }

    val rule = limits.firstOrNull { it.appIdentifier == packageName && it.enabled }
      ?: return "Bu uygulama için aktif limit yok"

    val cal = Calendar.getInstance(zone).apply { timeInMillis = nowEpochMs }
    val isoWeekday = toIsoWeekday(cal.get(Calendar.DAY_OF_WEEK))
    if (rule.weekdays.isNotEmpty() && isoWeekday !in rule.weekdays) {
      return "Bugün bu limit pasif"
    }

    if (rule.dailyLimitSeconds > 0) {
      val used = todayUsageSecondsByPackage[packageName] ?: 0L
      val remSec = (rule.dailyLimitSeconds - used).coerceAtLeast(0L)
      if (remSec == 0L) return "Günlük limit doldu"
      val remMin = (remSec / 60L).coerceAtLeast(1L)
      return "Günlük limite $remMin dk kaldı"
    }

    val startMin = parseHhMm(rule.scheduleStart)
    if (startMin != null) {
      val nowMin = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
      val diff = if (startMin >= nowMin) startMin - nowMin else (24 * 60 - nowMin) + startMin
      if (diff > 0) return "Zamanlanmış kilide $diff dk kaldı"
    }

    return "Limit izleniyor"
  }
}
