package app.dijitalgardiyan.usagestats

import android.content.Context
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Sosyal medya uygulamalarındaki günlük kaydırma (Reels/Shorts/akış) ve
 * pencere/hikâye geçişi sayılarını cihazda saklar.
 *
 * Ekran metni okunmaz; yalnızca servisin ürettiği jest/akış sayımı paket bazında
 * saklanır. Sayımın doğruluğu servis tarafında (tek jest = tek geçiş) sağlanır,
 * burada yalnızca çok kısa bir güvenlik aralığı uygulanır.
 */
object SocialStatsStore {

  private const val PREFS_NAME = "dijital_gardiyan_social_stats_v2"
  private const val KEY_DATE = "stats_date"
  private const val KEY_SCROLLS_BY_PKG = "scrolls_by_pkg"
  private const val KEY_TRANSITIONS_BY_PKG = "transitions_by_pkg"
  private const val KEY_LAST_SCROLL_AT = "last_scroll_at"
  private const val SCROLL_DEBOUNCE_MS = 120L

  val socialPackages: Map<String, String> = mapOf(
    "com.instagram.android" to "Instagram",
    "com.zhiliaoapp.musically" to "TikTok",
    "com.ss.android.ugc.trill" to "TikTok",
    "com.google.android.youtube" to "YouTube",
    "com.twitter.android" to "X",
    "com.facebook.katana" to "Facebook",
    "com.snapchat.android" to "Snapchat",
    "com.reddit.frontpage" to "Reddit",
  )

  data class SocialSnapshot(
    val date: String,
    val totalScrolls: Int,
    val totalTransitions: Int,
    val byApp: List<AppSocialCount>,
    /** En son sayılan geçişin zamanı; 0 ise bugün hiç sayım yok. */
    val lastScrollAtMs: Long,
  )

  data class AppSocialCount(
    val packageName: String,
    val displayName: String,
    val scrolls: Int,
    val transitions: Int,
  )

  private var lastScrollPkg: String? = null
  private var lastScrollAtMs = 0L

  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  private fun todayKey(): String =
    SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

  private fun ensureToday(context: Context): String {
    val p = prefs(context)
    val today = todayKey()
    if (p.getString(KEY_DATE, null) != today) {
      p.edit()
        .putString(KEY_DATE, today)
        .putString(KEY_SCROLLS_BY_PKG, "{}")
        .putString(KEY_TRANSITIONS_BY_PKG, "{}")
        .putLong(KEY_LAST_SCROLL_AT, 0L)
        .apply()
    }
    return today
  }

  fun isSocialApp(packageName: String): Boolean = packageName in socialPackages

  fun recordScroll(context: Context, packageName: String, nowMs: Long = System.currentTimeMillis()) {
    if (!isSocialApp(packageName)) return
    if (packageName == lastScrollPkg && (nowMs - lastScrollAtMs) < SCROLL_DEBOUNCE_MS) return
    lastScrollPkg = packageName
    lastScrollAtMs = nowMs
    incrementKey(context, KEY_SCROLLS_BY_PKG, packageName)
    prefs(context).edit().putLong(KEY_LAST_SCROLL_AT, nowMs).apply()
  }

  fun recordTransition(context: Context, packageName: String) {
    if (!isSocialApp(packageName)) return
    incrementKey(context, KEY_TRANSITIONS_BY_PKG, packageName)
  }

  private fun incrementKey(context: Context, prefKey: String, packageName: String) {
    ensureToday(context)
    val p = prefs(context)
    val obj = runCatching { JSONObject(p.getString(prefKey, "{}") ?: "{}") }.getOrElse { JSONObject() }
    obj.put(packageName, obj.optInt(packageName, 0) + 1)
    p.edit().putString(prefKey, obj.toString()).apply()
  }

  fun snapshot(context: Context): SocialSnapshot {
    val today = ensureToday(context)
    val p = prefs(context)
    val scrolls = parseMap(p.getString(KEY_SCROLLS_BY_PKG, "{}"))
    val transitions = parseMap(p.getString(KEY_TRANSITIONS_BY_PKG, "{}"))

    val allPkgs = (scrolls.keys + transitions.keys).distinct()
    val byApp = allPkgs.map { pkg ->
      AppSocialCount(
        packageName = pkg,
        displayName = socialPackages[pkg] ?: pkg,
        scrolls = scrolls[pkg] ?: 0,
        transitions = transitions[pkg] ?: 0,
      )
    }.sortedByDescending { it.scrolls + it.transitions }

    return SocialSnapshot(
      date = today,
      totalScrolls = byApp.sumOf { it.scrolls },
      totalTransitions = byApp.sumOf { it.transitions },
      byApp = byApp,
      lastScrollAtMs = p.getLong(KEY_LAST_SCROLL_AT, 0L),
    )
  }

  private fun parseMap(raw: String?): Map<String, Int> {
    if (raw.isNullOrBlank()) return emptyMap()
    return runCatching {
      val obj = JSONObject(raw)
      buildMap {
        val keys = obj.keys()
        while (keys.hasNext()) {
          val k = keys.next()
          put(k, obj.optInt(k, 0))
        }
      }
    }.getOrDefault(emptyMap())
  }
}
