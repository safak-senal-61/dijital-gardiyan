package app.dijitalgardiyan.usagestats

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Kuralları, aktif odak oturumunu ve günlük kullanım önbelleğini SharedPreferences'ta saklar.
 * AccessibilityService, ForegroundService ve BootReceiver süreç yeniden başlasa bile buradan okur.
 */
object GuardianPolicyStore {

  private const val PREFS_NAME = "dijital_gardiyan_policy_v1"
  private const val KEY_LIMITS = "limits_json"
  private const val KEY_FOCUS_ACTIVE = "focus_active"
  private const val KEY_FOCUS_END_MS = "focus_end_ms"
  private const val KEY_FOCUS_APPS = "focus_apps_json"
  private const val KEY_USAGE_MAP = "usage_map_json"
  private const val KEY_SHAKE_PEEK = "shake_peek_enabled"
  private const val KEY_LAST_BLOCKED_PKG = "last_blocked_pkg"
  private const val KEY_LAST_BLOCKED_AT = "last_blocked_at"

  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  fun saveLimitsJson(context: Context, json: String) {
    prefs(context).edit().putString(KEY_LIMITS, json).apply()
  }

  fun loadLimits(context: Context): List<LimitEvaluator.LimitRule> {
    val raw = prefs(context).getString(KEY_LIMITS, null) ?: return emptyList()
    return runCatching {
      val array = JSONArray(raw)
      buildList {
        for (i in 0 until array.length()) {
          val obj = array.optJSONObject(i) ?: continue
          val weekdaysArray = obj.optJSONArray("weekdays")
          val weekdays = buildList {
            if (weekdaysArray != null) {
              for (j in 0 until weekdaysArray.length()) {
                add(weekdaysArray.optInt(j))
              }
            }
          }
          add(
            LimitEvaluator.LimitRule(
              appIdentifier = obj.optString("appIdentifier"),
              displayName = obj.optString("displayName"),
              dailyLimitSeconds = obj.optLong("dailyLimitSeconds", 0L),
              scheduleStart = obj.optString("scheduleStart").takeIf { it.isNotBlank() && it != "null" },
              scheduleEnd = obj.optString("scheduleEnd").takeIf { it.isNotBlank() && it != "null" },
              weekdays = weekdays,
              lockDuringFocus = obj.optBoolean("lockDuringFocus", true),
              enabled = obj.optBoolean("enabled", true),
            ),
          )
        }
      }
    }.getOrDefault(emptyList())
  }

  fun saveFocusSession(context: Context, blockedApps: List<String>, durationSeconds: Long) {
    val endEpochMs = System.currentTimeMillis() + (durationSeconds.coerceAtLeast(0L) * 1000L)
    val appsJson = JSONArray(blockedApps).toString()
    prefs(context).edit()
      .putBoolean(KEY_FOCUS_ACTIVE, true)
      .putLong(KEY_FOCUS_END_MS, endEpochMs)
      .putString(KEY_FOCUS_APPS, appsJson)
      .apply()
  }

  fun clearFocusSession(context: Context) {
    prefs(context).edit()
      .putBoolean(KEY_FOCUS_ACTIVE, false)
      .putLong(KEY_FOCUS_END_MS, 0L)
      .putString(KEY_FOCUS_APPS, "[]")
      .apply()
  }

  fun loadFocusRule(context: Context): LimitEvaluator.FocusRule {
    val p = prefs(context)
    val active = p.getBoolean(KEY_FOCUS_ACTIVE, false)
    val endMs = p.getLong(KEY_FOCUS_END_MS, 0L)
    if (!active || endMs <= System.currentTimeMillis()) {
      return LimitEvaluator.FocusRule(active = false, endEpochMs = 0L, blockedApps = emptySet())
    }
    val rawApps = p.getString(KEY_FOCUS_APPS, "[]") ?: "[]"
    val blocked = runCatching {
      val arr = JSONArray(rawApps)
      buildSet {
        for (i in 0 until arr.length()) {
          val pkg = arr.optString(i)
          if (pkg.isNotBlank()) add(pkg)
        }
      }
    }.getOrDefault(emptySet())
    return LimitEvaluator.FocusRule(active = true, endEpochMs = endMs, blockedApps = blocked)
  }

  fun saveTodayUsageMap(context: Context, map: Map<String, Long>) {
    val obj = JSONObject()
    map.forEach { (k, v) -> obj.put(k, v) }
    prefs(context).edit().putString(KEY_USAGE_MAP, obj.toString()).apply()
  }

  fun loadTodayUsageMap(context: Context): Map<String, Long> {
    val raw = prefs(context).getString(KEY_USAGE_MAP, null) ?: return emptyMap()
    return runCatching {
      val obj = JSONObject(raw)
      buildMap {
        val keys = obj.keys()
        while (keys.hasNext()) {
          val key = keys.next()
          put(key, obj.optLong(key, 0L))
        }
      }
    }.getOrDefault(emptyMap())
  }

  fun hasActiveProtection(context: Context): Boolean {
    val hasEnabledLimits = loadLimits(context).any { it.enabled }
    val hasFocus = loadFocusRule(context).active
    val hasCycles = CycleEngine.load(context).isNotEmpty()
    // Sallama kartı açıksa servis de çalışmalı: Android arka plandaki uygulamalara sensör vermez.
    return hasEnabledLimits || hasFocus || hasCycles || isShakePeekEnabled(context)
  }

  // --- Ebeveyn şifresi ---
  private const val KEY_PIN = "parent_pin"
  private const val KEY_BYPASS = "bypass_json"

  fun hasPin(context: Context): Boolean = prefs(context).getString(KEY_PIN, null) != null

  fun setPin(context: Context, pin: String) {
    if (pin.isBlank()) { prefs(context).edit().remove(KEY_PIN).apply(); return }
    val salt = java.util.UUID.randomUUID().toString().take(12)
    prefs(context).edit().putString(KEY_PIN, "$salt:${hash(salt, pin)}").apply()
  }

  fun verifyPin(context: Context, pin: String): Boolean {
    val stored = prefs(context).getString(KEY_PIN, null) ?: return true
    val parts = stored.split(":")
    return parts.size == 2 && hash(parts[0], pin) == parts[1]
  }

  private fun hash(salt: String, pin: String): String =
    java.security.MessageDigest.getInstance("SHA-256").digest("$salt|$pin".toByteArray())
      .joinToString("") { "%02x".format(it) }

  /** Şifre doğru girilince uygulama için geçici izin: tüm kurallar bu süre boyunca yok sayılır. */
  fun grantBypass(context: Context, pkg: String, untilMs: Long) {
    val obj = runCatching { JSONObject(prefs(context).getString(KEY_BYPASS, "{}") ?: "{}") }.getOrDefault(JSONObject())
    obj.put(pkg, untilMs)
    prefs(context).edit().putString(KEY_BYPASS, obj.toString()).apply()
    CycleEngine.resetPackage(context, pkg)
  }

  fun isBypassed(context: Context, pkg: String, nowMs: Long): Boolean {
    val obj = runCatching { JSONObject(prefs(context).getString(KEY_BYPASS, "{}") ?: "{}") }.getOrNull() ?: return false
    return obj.optLong(pkg, 0L) > nowMs
  }

  fun setShakePeekEnabled(context: Context, enabled: Boolean) {
    prefs(context).edit().putBoolean(KEY_SHAKE_PEEK, enabled).apply()
  }

  fun isShakePeekEnabled(context: Context): Boolean =
    prefs(context).getBoolean(KEY_SHAKE_PEEK, true)

  /**
   * Sallama kartı, kilit ekranı kapandıktan sonra da "hangi uygulamanın kilidi"
   * sorusunu cevaplayabilmeli. Son engellenen paket süreç yeniden başlasa bile
   * kaybolmasın diye burada saklanır.
   */
  fun recordBlocked(context: Context, packageName: String, nowMs: Long) {
    prefs(context).edit()
      .putString(KEY_LAST_BLOCKED_PKG, packageName)
      .putLong(KEY_LAST_BLOCKED_AT, nowMs)
      .apply()
  }

  fun lastBlockedPackage(context: Context): String? =
    prefs(context).getString(KEY_LAST_BLOCKED_PKG, null)?.takeIf { it.isNotBlank() }

  fun lastBlockedAt(context: Context): Long =
    prefs(context).getLong(KEY_LAST_BLOCKED_AT, 0L)
}
