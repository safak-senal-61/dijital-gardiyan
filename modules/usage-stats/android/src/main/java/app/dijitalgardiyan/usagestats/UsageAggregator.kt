package app.dijitalgardiyan.usagestats

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import java.util.Calendar
import java.util.TimeZone

/**
 * `UsageEvents` akışından uygulama başına ön planda geçen süreyi çıkarır.
 *
 * Mantık saf tutulur (Android sınıflarına yalnızca olay alanları için bağlı),
 * böylece sınır durumları birim testleriyle doğrulanabilir: gece yarısını aşan
 * oturumlar, kapanışı gelmeyen (hâlâ açık) oturumlar ve çoklu görev geçişleri.
 */
object UsageAggregator {

  /** Tek bir uygulamanın bir gündeki toplam süresi (saniye). */
  data class AppTotal(val packageName: String, val seconds: Long)

  data class DayResult(
    val totalSeconds: Long,
    val apps: List<AppTotal>,
    val hourlySeconds: LongArray,
  )

  private const val TYPE_FOREGROUND = UsageEvents.Event.MOVE_TO_FOREGROUND
  private const val TYPE_BACKGROUND = UsageEvents.Event.MOVE_TO_BACKGROUND
  private const val TYPE_ACTIVITY_RESUMED = 1
  private const val TYPE_ACTIVITY_PAUSED = 2
  private const val TYPE_ACTIVITY_STOPPED = 23
  private const val TYPE_SCREEN_NON_INTERACTIVE = 16
  private const val TYPE_DEVICE_SHUTDOWN = 26

  private fun isForeground(eventType: Int): Boolean =
    eventType == TYPE_FOREGROUND || eventType == TYPE_ACTIVITY_RESUMED

  private fun isBackground(eventType: Int): Boolean =
    eventType == TYPE_BACKGROUND || eventType == TYPE_ACTIVITY_PAUSED || eventType == TYPE_ACTIVITY_STOPPED

  fun dayBounds(dateMillis: Long, zone: TimeZone): Pair<Long, Long> {
    val calendar = Calendar.getInstance(zone)
    calendar.timeInMillis = dateMillis
    calendar.set(Calendar.HOUR_OF_DAY, 0)
    calendar.set(Calendar.MINUTE, 0)
    calendar.set(Calendar.SECOND, 0)
    calendar.set(Calendar.MILLISECOND, 0)
    val start = calendar.timeInMillis
    calendar.add(Calendar.DAY_OF_YEAR, 1)
    return start to calendar.timeInMillis
  }

  /**
   * Olayları gün sınırlarına göre kırparak toplar.
   *
   * @param events (paket, olay türü, zaman damgası) üçlüleri; zaman sırasına
   *   göre gelmelidir (UsageStatsManager zaten sıralı verir).
   */
  fun aggregate(
    events: List<Triple<String, Int, Long>>,
    dayStart: Long,
    dayEnd: Long,
    now: Long,
  ): DayResult {
    val perApp = mutableMapOf<String, Long>()
    val hourly = LongArray(24)
    val openSince = mutableMapOf<String, Long>()

    fun add(packageName: String, from: Long, to: Long) {
      if (to <= from) return
      val start = maxOf(from, dayStart)
      val end = minOf(to, dayEnd)
      if (end <= start) return
      val seconds = (end - start) / 1000
      if (seconds <= 0) return
      perApp[packageName] = (perApp[packageName] ?: 0L) + seconds
      val hourStart = hourIndex(start, dayStart)
      val hourEnd = hourIndex(end - 1, dayStart)
      for (hour in hourStart..hourEnd) {
        if (hour !in 0..23) continue
        val sliceStart = maxOf(start, dayStart + hour * 3_600_000L)
        val sliceEnd = minOf(end, dayStart + (hour + 1) * 3_600_000L)
        if (sliceEnd > sliceStart) hourly[hour] += (sliceEnd - sliceStart) / 1000
      }
    }

    for ((packageName, type, timestamp) in events) {
      if (timestamp < dayStart || timestamp > dayEnd) continue
      if (type == TYPE_SCREEN_NON_INTERACTIVE || type == TYPE_DEVICE_SHUTDOWN) {
        // Ekran kapandı: Ayarlar > Dijital Denge gibi açık tüm oturumlar o anda biter.
        for ((pkg, since) in openSince) add(pkg, since, timestamp)
        openSince.clear()
        continue
      }
      if (isForeground(type)) {
        // Aynı uygulama için ardışık ön plan olayı: sonuncusu geçerlidir.
        if (openSince[packageName] == null) openSince[packageName] = timestamp
      } else if (isBackground(type)) {
        val since = openSince.remove(packageName)
        if (since != null) add(packageName, since, timestamp)
      }
    }

    // Gün sonunda hâlâ açık olan oturum: şimdiki zamanla (veya gün sonuyla) kapat.
    val closeAt = minOf(now, dayEnd)
    for ((packageName, since) in openSince) {
      add(packageName, since, closeAt)
    }

    val apps = perApp
      .filterValues { it > 0 }
      .map { (packageName, seconds) -> AppTotal(packageName, seconds) }
      .sortedByDescending { it.seconds }

    return DayResult(apps.sumOf { it.seconds }, apps, hourly)
  }

  private fun hourIndex(timestamp: Long, dayStart: Long): Int {
    val diff = timestamp - dayStart
    if (diff <= 0) return 0
    return (diff / 3_600_000L).toInt().coerceIn(0, 23)
  }
}
