package app.dijitalgardiyan.usagestats

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import java.util.TimeZone

/** Bugünün uygulama bazlı süresini hesaplar (modül, izleme servisi ve sallama kartı ortak kullanır). */
object UsageSnapshot {

  /** Dijital Denge'nin listelemediği paketler: ana ekran (launcher) ve sistem arayüzü. */
  fun hiddenPackages(context: Context): Set<String> {
    val result = mutableSetOf("com.android.systemui", "android")
    runCatching {
      val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
      context.packageManager.queryIntentActivities(home, 0).forEach { result.add(it.activityInfo.packageName) }
    }
    return result
  }

  fun todayMap(context: Context): Map<String, Long> {
    val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager ?: return emptyMap()
    val now = System.currentTimeMillis()
    val (start, end) = UsageAggregator.dayBounds(now, TimeZone.getDefault())
    val raw = mutableListOf<Triple<String, Int, Long>>()
    runCatching {
      val events = usm.queryEvents(start, minOf(end, now))
      val event = UsageEvents.Event()
      while (events.hasNextEvent()) {
        events.getNextEvent(event)
        raw.add(Triple(event.packageName ?: continue, event.eventType, event.timeStamp))
      }
    }
    val hidden = hiddenPackages(context)
    val day = UsageAggregator.aggregate(raw, start, end, now)
    if (day.apps.isNotEmpty()) {
      return day.apps.filter { it.packageName !in hidden }.associate { it.packageName to it.seconds }
    }
    return runCatching {
      usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, start, end)
        .orEmpty()
        .filter { it.firstTimeStamp >= start - 3_600_000L && it.totalTimeInForeground >= 1_000L && it.packageName !in hidden }
        .groupBy { it.packageName }
        .mapValues { (_, list) -> list.sumOf { it.totalTimeInForeground } / 1000L }
    }.getOrDefault(emptyMap())
  }

  /** Son 10 dakikadaki olaylardan hâlâ ön planda olan paketi ve geliş zamanını bulur. */
  fun currentForeground(context: Context): Pair<String, Long>? {
    val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager ?: return null
    val now = System.currentTimeMillis()
    var pkg: String? = null
    var ts = 0L
    val paused = HashMap<String, Long>()
    runCatching {
      val events = usm.queryEvents(now - 600_000L, now)
      val e = UsageEvents.Event()
      while (events.hasNextEvent()) {
        events.getNextEvent(e)
        val p = e.packageName ?: continue
        when (e.eventType) {
          UsageEvents.Event.ACTIVITY_RESUMED -> { pkg = p; ts = e.timeStamp }
          UsageEvents.Event.ACTIVITY_PAUSED, 23, 16 -> paused[p] = e.timeStamp
        }
      }
    }
    val p = pkg ?: return null
    if ((paused[p] ?: 0L) > ts) return null
    return p to ts
  }
}
