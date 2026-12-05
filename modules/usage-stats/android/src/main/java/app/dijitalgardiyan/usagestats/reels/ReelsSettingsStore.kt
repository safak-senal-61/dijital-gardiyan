package app.dijitalgardiyan.usagestats.reels

import android.content.Context
import org.json.JSONObject

/**
 * Reels ayarları ve günlük uygulama durumu.
 *
 * Ayar yazımı seyrek olduğu için hafif anahtar-değer deposu yeterli; asıl
 * istatistikler SQLite'tadır. Değerler her okumada doğrulanır, bozuk JSON
 * uygulamayı kilitlemez.
 */
object ReelsSettingsStore {

  private const val PREFS = "dijital_gardiyan_reels_v1"
  private const val KEY_SETTINGS = "settings_json"
  private const val KEY_BREAK_DATE = "break_date"
  private const val KEY_BREAK_END = "break_end_ms"
  private const val KEY_RELEASED_DATE = "released_date"
  private const val KEY_WARNED_DATE = "warned_date"

  data class EnforcementState(
    val breakDate: String = "",
    val breakEndMs: Long = 0L,
    val releasedDate: String = "",
    val warnedDate: String = "",
  )

  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  @Synchronized
  fun load(context: Context): ReelsSettings {
    val raw = prefs(context).getString(KEY_SETTINGS, null) ?: return ReelsSettings()
    return runCatching {
      val obj = JSONObject(raw)
      val weekdayLimits = mutableMapOf<Int, Int>()
      obj.optJSONObject("weekdayLimits")?.let { map ->
        val keys = map.keys()
        while (keys.hasNext()) {
          val key = keys.next()
          val day = key.toIntOrNull() ?: continue
          if (day in 1..7) weekdayLimits[day] = map.optInt(key, 0)
        }
      }
      ReelsSettings(
        trackingEnabled = obj.optBoolean("trackingEnabled", true),
        enforcementEnabled = obj.optBoolean("enforcementEnabled", false),
        dailyLimit = obj.optInt("dailyLimit", 30),
        breakMinutes = obj.optInt("breakMinutes", 5),
        warningThresholdPercent = obj.optInt("warningThresholdPercent", 80),
        weekdayLimits = weekdayLimits,
      ).sanitized()
    }.getOrDefault(ReelsSettings())
  }

  @Synchronized
  fun save(context: Context, settings: ReelsSettings): ReelsSettings {
    val sanitized = settings.sanitized()
    val weekday = JSONObject()
    sanitized.weekdayLimits.forEach { (day, limit) -> weekday.put(day.toString(), limit) }
    val obj = JSONObject().apply {
      put("trackingEnabled", sanitized.trackingEnabled)
      put("enforcementEnabled", sanitized.enforcementEnabled)
      put("dailyLimit", sanitized.dailyLimit)
      put("breakMinutes", sanitized.breakMinutes)
      put("warningThresholdPercent", sanitized.warningThresholdPercent)
      put("weekdayLimits", weekday)
    }
    prefs(context).edit().putString(KEY_SETTINGS, obj.toString()).apply()
    return sanitized
  }

  @Synchronized
  fun update(context: Context, transform: (ReelsSettings) -> ReelsSettings): ReelsSettings =
    save(context, transform(load(context)))

  @Synchronized
  fun state(context: Context): EnforcementState {
    val p = prefs(context)
    return EnforcementState(
      breakDate = p.getString(KEY_BREAK_DATE, "") ?: "",
      breakEndMs = p.getLong(KEY_BREAK_END, 0L),
      releasedDate = p.getString(KEY_RELEASED_DATE, "") ?: "",
      warnedDate = p.getString(KEY_WARNED_DATE, "") ?: "",
    )
  }

  @Synchronized
  fun startBreak(context: Context, date: String, endMs: Long) {
    prefs(context).edit()
      .putString(KEY_BREAK_DATE, date)
      .putLong(KEY_BREAK_END, endMs)
      .apply()
  }

  @Synchronized
  fun releaseForToday(context: Context, date: String) {
    prefs(context).edit()
      .putString(KEY_RELEASED_DATE, date)
      .remove(KEY_BREAK_END)
      .putString(KEY_BREAK_DATE, "")
      .apply()
  }

  @Synchronized
  fun markWarned(context: Context, date: String) {
    prefs(context).edit().putString(KEY_WARNED_DATE, date).apply()
  }

  /** Test / sıfırlama: günlük mola ve uyarı işaretlerini temizler. */
  @Synchronized
  fun clearDailyState(context: Context) {
    prefs(context).edit()
      .remove(KEY_BREAK_DATE)
      .remove(KEY_BREAK_END)
      .remove(KEY_RELEASED_DATE)
      .remove(KEY_WARNED_DATE)
      .apply()
  }
}
