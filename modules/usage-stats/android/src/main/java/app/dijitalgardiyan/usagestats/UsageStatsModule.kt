package app.dijitalgardiyan.usagestats

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.LauncherApps
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * Dijital Gardiyan — Android kullanım istatistikleri.
 *
 * Veri kaynağı `UsageStatsManager`'dır (kullanıcı Ayarlar > Özel uygulama
 * erişimi > Kullanım erişimi iznini vermeden hiçbir şey okunmaz). Toplam
 * süreler cihazda hesaplanır; ham olay akışı dışarı çıkmaz. Simgeler
 * `PackageManager`'dan yerelden okunur, ağa çıkmaz.
 *
 * İzin yoksa modül `denied` döner ve uydurma veri üretmez.
 */
class UsageStatsModule : Module() {

  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context yok" }

  private val icons by lazy { AppIconLoader(context.packageManager) }

  private val dateFormat = SimpleDateFormat("yyyy-MM-dd", Locale.US)

  override fun definition() = ModuleDefinition {
    Name("UsageStats")

    AsyncFunction("getPermissionStatus") {
      when {
        Build.VERSION.SDK_INT < Build.VERSION_CODES.LOLLIPOP -> "unavailable"
        hasUsageAccess() -> "granted"
        else -> "denied"
      }
    }

    AsyncFunction("requestUsagePermission") {
      // Sistem ayarı ekranı açılır; sonuç oradan dönüşte getPermissionStatus ile okunur.
      // Önce uygulamaya özel ekranı dene (Android 11+), olmazsa genel Kullanım erişimi listesini aç.
      val specific = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        data = Uri.parse("package:${context.packageName}")
      }
      val generic = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      val fallbackSettings = Intent(Settings.ACTION_SETTINGS).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
      val opened = runCatching { context.startActivity(specific) }.isSuccess ||
        runCatching { context.startActivity(generic) }.isSuccess
      if (!opened) runCatching { context.startActivity(fallbackSettings) }
    }

    AsyncFunction("getInstalledApps") {
      if (!hasUsageAccess()) return@AsyncFunction emptyList<Map<String, Any?>>()
      launcherApps()
    }

    AsyncFunction("getTodayUsage") {
      buildDay(Calendar.getInstance().timeInMillis)
    }

    AsyncFunction("getUsageByDate") { date: String ->
      val parsed = runCatching { dateFormat.parse(date) }.getOrNull()
        ?: throw IllegalArgumentException("Tarih biçimi YYYY-MM-DD olmalı")
      buildDay(parsed.time)
    }

    AsyncFunction("getWeeklyUsage") {
      val days = mutableListOf<Map<String, Any?>>()
      val calendar = Calendar.getInstance()
      for (offset in 6 downTo 0) {
        val day = Calendar.getInstance().apply {
          timeInMillis = calendar.timeInMillis
          add(Calendar.DAY_OF_YEAR, -offset)
        }
        days.add(buildDay(day.timeInMillis))
      }
      days
    }

    AsyncFunction("getBlockingPermissionStatus") {
      when {
        Build.VERSION.SDK_INT < Build.VERSION_CODES.LOLLIPOP -> "unavailable"
        isAccessibilityEnabled() -> "granted"
        else -> "denied"
      }
    }

    AsyncFunction("requestBlockingPermission") {
      val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.startActivity(intent)
    }

    AsyncFunction("syncBlockingRules") { rulesJson: String ->
      GuardianPolicyStore.saveLimitsJson(context, rulesJson)
      GuardianMonitorService.syncServiceState(context)
    }

    AsyncFunction("startFocusBlock") { blockedApps: List<String>, durationSeconds: Int ->
      GuardianPolicyStore.saveFocusSession(context, blockedApps, durationSeconds.toLong())
      GuardianMonitorService.syncServiceState(context)
      isAccessibilityEnabled()
    }

    AsyncFunction("stopFocusBlock") {
      GuardianPolicyStore.clearFocusSession(context)
      GuardianMonitorService.syncServiceState(context)
    }

    AsyncFunction("setShakePeekEnabled") { enabled: Boolean ->
      GuardianPolicyStore.setShakePeekEnabled(context, enabled)
      GuardianAccessibilityService.refreshShakeState()
    }

    AsyncFunction("getTodaySocialStats") {
      val snap = SocialStatsStore.snapshot(context)
      mapOf(
        "date" to snap.date,
        "totalScrolls" to snap.totalScrolls,
        "totalTransitions" to snap.totalTransitions,
        "byApp" to snap.byApp.map { app ->
          mapOf(
            "packageName" to app.packageName,
            "displayName" to app.displayName,
            "scrolls" to app.scrolls,
            "transitions" to app.transitions,
          )
        },
      )
    }
  }

  /** Dijital Gardiyan AccessibilityService'i ayarlardan etkinleştirilmiş mi? */
  private fun isAccessibilityEnabled(): Boolean {
    val expected = ComponentName(context, GuardianAccessibilityService::class.java).flattenToString()
    val enabled = Settings.Secure.getString(
      context.contentResolver,
      Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
    ) ?: return false
    return enabled.split(':').any { it.equals(expected, ignoreCase = true) }
  }

  /** Ayarlar'daki "kullanım erişimi" izni verilmiş mi? */
  private fun hasUsageAccess(): Boolean {
    val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager ?: return false
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      appOps.unsafeCheckOpNoThrow(
        AppOpsManager.OPSTR_GET_USAGE_STATS,
        Process.myUid(),
        context.packageName,
      )
    } else {
      @Suppress("DEPRECATION")
      appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    }
    if (mode == AppOpsManager.MODE_ALLOWED) return true
    // Bazı cihazlar izin verilmiş olsa bile MODE_DEFAULT döner; bu durumda manifest iznine bak.
    return mode == AppOpsManager.MODE_DEFAULT &&
      context.checkCallingOrSelfPermission(android.Manifest.permission.PACKAGE_USAGE_STATS) ==
      android.content.pm.PackageManager.PERMISSION_GRANTED
  }

  private fun usageStatsManager(): UsageStatsManager? =
    context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager

  /** Launcher'da görünen uygulamalar: paket adı, etiket ve yerel simge. */
  private fun launcherApps(): List<Map<String, Any?>> {
    val launcher = context.getSystemService(Context.LAUNCHER_APPS_SERVICE) as? LauncherApps ?: return emptyList()
    val result = mutableListOf<Map<String, Any?>>()
    val seen = mutableSetOf<String>()
    val userManager = context.getSystemService(Context.USER_SERVICE) as? android.os.UserManager
    val profiles = userManager?.userProfiles ?: emptyList()
    for (profile in profiles) {
      runCatching {
        launcher.getActivityList(null, profile).forEach { activity ->
          val packageName = activity.applicationInfo.packageName
          if (!seen.add(packageName)) return@forEach
          result.add(
            mapOf(
              "appIdentifier" to packageName,
              "displayName" to activity.label.toString(),
              "iconUri" to icons.iconDataUri(packageName),
            ),
          )
        }
      }
    }
    return result.sortedBy { (it["displayName"] as? String)?.lowercase(Locale.ROOT) }
  }

  /** Bir günün toplamını ve uygulama kırılımını üretir. */
  private fun buildDay(dateMillis: Long): Map<String, Any?> {
    val zone: TimeZone = TimeZone.getDefault()
    val (dayStart, dayEnd) = UsageAggregator.dayBounds(dateMillis, zone)
    val dayKey = dateFormat.format(Date(dayStart))

    if (!hasUsageAccess()) {
      return emptyDay(dayKey)
    }
    val manager = usageStatsManager() ?: return emptyDay(dayKey)

    val events = mutableListOf<Triple<String, Int, Long>>()
    runCatching {
      val iterator = manager.queryEvents(dayStart, dayEnd)
      val event = UsageEvents.Event()
      while (iterator.hasNextEvent()) {
        iterator.getNextEvent(event)
        val packageName = event.packageName ?: continue
        events.add(Triple(packageName, event.eventType, event.timeStamp))
      }
    }

    val result = UsageAggregator.aggregate(events, dayStart, dayEnd, System.currentTimeMillis())

    // Ayarlar > Uygulamalar ekranı sistemin günlük istatistiğini (queryUsageStats) kullanır.
    // Olay tabanlı hesap bir gün için boş/eksikse (ör. olay kaydı silinmiş eski günler,
    // Xiaomi/Samsung vb.) her uygulama için iki kaynaktan büyük olan değer alınır.
    val statsSeconds = HashMap<String, Long>()
    runCatching {
      manager.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, dayStart, dayEnd)
        .filter { it.packageName != context.packageName && it.totalTimeInForeground >= 1_000L }
        // Yalnızca bu güne ait kovalar (komşu günlerden taşan kayıtları dışarıda bırak).
        .filter { it.firstTimeStamp < dayEnd && it.lastTimeStamp >= dayStart }
        .forEach { stat ->
          val sec = stat.totalTimeInForeground / 1000L
          val prev = statsSeconds[stat.packageName] ?: 0L
          if (sec > prev) statsSeconds[stat.packageName] = sec
        }
    }
    val merged = HashMap<String, Long>()
    result.apps.forEach { merged[it.packageName] = it.seconds }
    statsSeconds.forEach { (pkg, sec) ->
      val current = merged[pkg] ?: 0L
      if (sec > current) merged[pkg] = sec
    }
    val resolvedApps = merged
      .filter { it.value > 0L }
      .map { UsageAggregator.AppTotal(it.key, it.value) }
      .sortedByDescending { it.seconds }
    val totalSec = maxOf(result.totalSeconds, resolvedApps.sumOf { it.seconds })

    val apps = resolvedApps.map { app ->
      mapOf(
        "appIdentifier" to app.packageName,
        "displayName" to (icons.label(app.packageName) ?: app.packageName),
        "durationSeconds" to app.seconds,
        "category" to categoryOf(app.packageName),
        "iconUri" to icons.iconDataUri(app.packageName),
      )
    }

    return mapOf(
      "date" to dayKey,
      "totalSeconds" to totalSec,
      "apps" to apps,
      "hourlySeconds" to result.hourlySeconds.toList(),
    )
  }

  private fun emptyDay(dateKey: String): Map<String, Any?> = mapOf(
    "date" to dateKey,
    "totalSeconds" to 0L,
    "apps" to emptyList<Map<String, Any?>>(),
    "hourlySeconds" to List(24) { 0L },
  )

  /** Uygulama kategorisi: sistemin kendi kategorisi varsa ondan, yoksa "other". */
  private fun categoryOf(packageName: String): String {
    val info: ApplicationInfo = runCatching {
      context.packageManager.getApplicationInfo(packageName, 0)
    }.getOrNull() ?: return "other"
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return "other"
    return when (info.category) {
      ApplicationInfo.CATEGORY_SOCIAL -> "social"
      ApplicationInfo.CATEGORY_VIDEO -> "video"
      ApplicationInfo.CATEGORY_GAME -> "games"
      ApplicationInfo.CATEGORY_PRODUCTIVITY -> "productivity"
      ApplicationInfo.CATEGORY_AUDIO -> "video"
      ApplicationInfo.CATEGORY_NEWS -> "other"
      else -> "other"
    }
  }
}
