package app.dijitalgardiyan.usagestats.reels

import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/** Yerel gün sınırları; gece yarısı ve saat dilimi değişimini doğal olarak izler. */
object ReelsDate {

  fun key(nowMs: Long, zone: TimeZone = TimeZone.getDefault()): String =
    format("yyyy-MM-dd", zone).format(Date(nowMs))

  fun monthKey(nowMs: Long, zone: TimeZone = TimeZone.getDefault()): String =
    format("yyyy-MM", zone).format(Date(nowMs))

  fun isoWeekday(nowMs: Long, zone: TimeZone = TimeZone.getDefault()): Int {
    val cal = Calendar.getInstance(zone).apply { timeInMillis = nowMs }
    return when (cal.get(Calendar.DAY_OF_WEEK)) {
      Calendar.MONDAY -> 1
      Calendar.TUESDAY -> 2
      Calendar.WEDNESDAY -> 3
      Calendar.THURSDAY -> 4
      Calendar.FRIDAY -> 5
      Calendar.SATURDAY -> 6
      else -> 7
    }
  }

  /** Bugün dahil son `days` günün anahtarları (eskiden yeniye). */
  fun lastDays(days: Int, nowMs: Long, zone: TimeZone = TimeZone.getDefault()): List<String> {
    val cal = Calendar.getInstance(zone).apply { timeInMillis = nowMs }
    return buildList {
      for (offset in (days - 1).coerceAtLeast(0) downTo 0) {
        val c = Calendar.getInstance(zone).apply {
          timeInMillis = cal.timeInMillis
          add(Calendar.DAY_OF_YEAR, -offset)
        }
        add(format("yyyy-MM-dd", zone).format(Date(c.timeInMillis)))
      }
    }
  }

  private fun format(pattern: String, zone: TimeZone): SimpleDateFormat =
    SimpleDateFormat(pattern, Locale.US).apply { timeZone = zone }
}
