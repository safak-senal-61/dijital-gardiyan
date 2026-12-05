package app.dijitalgardiyan.usagestats.reels

import kotlin.math.ceil

/**
 * Reels limiti, uyarı eşiği ve zorunlu mola kararını veren saf mantık.
 *
 * Politika:
 *  - Günlük limit dolunca native tarafta mola başlatılır ve Instagram ön
 *    plandaysa tam ekran mola gösterilir.
 *  - Mola bittiğinde o gün için kalan erişim serbest bırakılır; günlük toplam
 *    ve geçmiş korunur. Limit yarın yeniden uygulanır.
 *  - Limit 0 ise Reels limiti kapalıdır; yalnızca izleme yapılır.
 *  - Uyarı eşiği aşıldığında bir kez bildirim üretilir; sayaç sıfırlanmaz.
 */
object ReelsLimitEvaluator {

  fun evaluate(
    settings: ReelsSettings,
    state: ReelsSettingsStore.EnforcementState,
    todayKey: String,
    isoWeekday: Int,
    consumed: Int,
    nowMs: Long,
  ): ReelsLimitDecision {
    val limit = settings.limitForWeekday(isoWeekday)
    val safeConsumed = consumed.coerceAtLeast(0)
    if (limit <= 0) {
      return ReelsLimitDecision(
        limit = 0,
        consumed = safeConsumed,
        remaining = 0,
        percent = 0,
        warning = false,
        reached = false,
        blocked = false,
        breakEndMs = 0L,
        breakMinutes = settings.breakMinutes,
        releasedForToday = false,
        reason = "limit_disabled",
      )
    }

    val remaining = (limit - safeConsumed).coerceAtLeast(0)
    val percent = ((safeConsumed.toLong() * 100L) / limit.toLong()).coerceAtMost(999L).toInt()
    val warningAt = ceil(limit * (settings.warningThresholdPercent / 100.0)).toInt().coerceAtLeast(1)
    val warning = safeConsumed >= warningAt && safeConsumed < limit
    val reached = safeConsumed >= limit
    val released = state.releasedDate == todayKey

    val breakForToday = state.breakDate == todayKey && state.breakEndMs > 0L
    val breakActive = breakForToday && state.breakEndMs > nowMs
    val breakFinished = breakForToday && state.breakEndMs <= nowMs

    if (!settings.trackingEnabled) {
      return ReelsLimitDecision(
        limit, safeConsumed, remaining, percent, warning, reached, false, 0L,
        settings.breakMinutes, released, "tracking_disabled",
      )
    }

    if (!settings.enforcementEnabled) {
      return ReelsLimitDecision(
        limit, safeConsumed, remaining, percent, warning, reached, false, 0L,
        settings.breakMinutes, released, "enforcement_disabled",
      )
    }

    if (released || breakFinished) {
      return ReelsLimitDecision(
        limit, safeConsumed, remaining, percent, warning, reached, false, 0L,
        settings.breakMinutes, true, if (released) "released_today" else "break_finished",
      )
    }

    if (breakActive) {
      return ReelsLimitDecision(
        limit, safeConsumed, remaining, percent, warning, reached, true,
        state.breakEndMs, settings.breakMinutes, false, "break_active",
      )
    }

    return ReelsLimitDecision(
      limit, safeConsumed, remaining, percent, warning, reached, false, 0L,
      settings.breakMinutes, false, if (reached) "limit_reached" else "within_limit",
    )
  }
}
