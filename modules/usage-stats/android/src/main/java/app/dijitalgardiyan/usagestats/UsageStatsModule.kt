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
      openAccessibilitySettings()
    }

    AsyncFunction("openAppDetails") {
      launchFirst(
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}")),
        Intent(Settings.ACTION_APPLICATION_SETTINGS),
      )
    }

    AsyncFunction("getBackgroundStatus") {
      val pm = context.getSystemService(Context.POWER_SERVICE) as? android.os.PowerManager
      if (pm?.isIgnoringBatteryOptimizations(context.packageName) == true) "granted" else "denied"
    }

    AsyncFunction("requestBackgroundPermission") {
      val m = Build.MANUFACTURER.lowercase(Locale.ROOT)
      val intents = mutableListOf<Intent>()
      intents.add(
        Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${context.packageName}")),
      )
      when {
        m.contains("xiaomi") || m.contains("redmi") || m.contains("poco") -> {
          intents.add(Intent().setComponent(ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity")))
        }
        m.contains("huawei") || m.contains("honor") -> {
          intents.add(Intent().setComponent(ComponentName("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity")))
        }
        m.contains("oppo") || m.contains("realme") || m.contains("oneplus") -> {
          intents.add(Intent().setComponent(ComponentName("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity")))
          intents.add(Intent().setComponent(ComponentName("com.oplus.battery", "com.oplus.powermanager.fuelgaue.PowerUsageModelActivity")))
        }
        m.contains("vivo") -> {
          intents.add(Intent().setComponent(ComponentName("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity")))
        }
        m.contains("samsung") -> {
          intents.add(Intent().setComponent(ComponentName("com.samsung.android.lool", "com.samsung.android.sm.ui.battery.BatteryActivity")))
        }
      }
      intents.add(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
      intents.add(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}")))
      launchFirst(*intents.toTypedArray())
    }

    AsyncFunction("startGuardian") {
      GuardianMonitorService.syncServiceState(context)
    }

    AsyncFunction("startUseCycle") { apps: List<String>, useSeconds: Int, lockSeconds: Int ->
      CycleEngine.upsert(context, apps, useSeconds.toLong(), lockSeconds.toLong())
      // Döngü kaydedildi ve ön plan servisi sayacı işletecek. Erişilebilirlik
      // servisi ölmüş olsa bile sayaç ilerler; kilit ekranını göstermek için
      // ayrıca servisin çalışıyor olması gerekir. Hangi durumda olduğumuzu
      // istemciye açıkça söylüyoruz ki "başlamadı" izlenimi doğmasın.
      runCatching { GuardianMonitorService.syncServiceState(context) }
      when {
        !isAccessibilityEnabled() -> "no_accessibility"
        !GuardianAccessibilityService.isRunning() -> "service_stopped"
        else -> "ok"
      }
    }

    AsyncFunction("getUseCycles") {
      val now = System.currentTimeMillis()
      CycleEngine.load(context).map {
        mapOf(
          "appIdentifier" to it.pkg,
          "displayName" to AppLabels.resolve(context, it.pkg),
          "useSeconds" to it.useSec,
          "lockSeconds" to it.lockSec,
          "usedSeconds" to it.usedSec,
          "lockedUntilMs" to (if (it.lockedUntilMs > now) it.lockedUntilMs else 0L),
        )
      }
    }

    AsyncFunction("stopUseCycle") { pkg: String? ->
      CycleEngine.remove(context, pkg?.takeIf { it.isNotBlank() })
      GuardianMonitorService.syncServiceState(context)
    }

    AsyncFunction("hasParentPin") { GuardianPolicyStore.hasPin(context) }
    AsyncFunction("setParentPin") { pin: String -> GuardianPolicyStore.setPin(context, pin) }
    AsyncFunction("verifyParentPin") { pin: String -> GuardianPolicyStore.verifyPin(context, pin) }

    AsyncFunction("syncBlockingRules") { rulesJson: String ->
      GuardianPolicyStore.saveLimitsJson(context, rulesJson)
      GuardianMonitorService.syncServiceState(context)
    }

    AsyncFunction("startFocusBlock") { blockedApps: List<String>, durationSeconds: Int ->
      GuardianPolicyStore.saveFocusSession(context, blockedApps, durationSeconds.toLong())
      runCatching { GuardianMonitorService.syncServiceState(context) }
      isAccessibilityEnabled() && GuardianAccessibilityService.isRunning()
    }

    AsyncFunction("getFocusLockStatus") {
      val rule = GuardianPolicyStore.loadFocusRule(context)
      mapOf(
        "active" to rule.active,
        "endEpochMs" to rule.endEpochMs,
        "apps" to rule.blockedApps.toList(),
        "appNames" to rule.blockedApps.map { AppLabels.resolve(context, it) },
        "accessibilityEnabled" to isAccessibilityEnabled(),
      )
    }

    AsyncFunction("stopFocusBlock") {
      GuardianPolicyStore.clearFocusSession(context)
      GuardianMonitorService.syncServiceState(context)
    }

    AsyncFunction("getProtectionStatus") {
      val pm = context.getSystemService(Context.POWER_SERVICE) as? android.os.PowerManager
      val beat = GuardianAccessibilityService.lastHeartbeatMs()
      mapOf<String, Any>(
        "usageAccess" to hasUsageAccess(),
        "accessibilityEnabled" to isAccessibilityEnabled(),
        "serviceRunning" to GuardianAccessibilityService.isRunning(),
        "serviceHealthy" to GuardianAccessibilityService.isHealthy(),
        "lastHeartbeatMs" to beat,
        "heartbeatAgeMs" to if (beat > 0L) System.currentTimeMillis() - beat else -1L,
        "batteryUnrestricted" to (pm?.isIgnoringBatteryOptimizations(context.packageName) == true),
        "notificationsAllowed" to notificationsAllowed(),
        "sdkInt" to Build.VERSION.SDK_INT,
      )
    }

    AsyncFunction("openAccessibilitySettings") {
      openAccessibilitySettings()
    }

    AsyncFunction("restartProtection") {
      GuardianMonitorService.syncServiceState(context)
      GuardianAccessibilityService.isRunning()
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
        "lastScrollAtMs" to snap.lastScrollAtMs,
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
  private fun launchFirst(vararg intents: Intent) {
    for (intent in intents) {
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      if (runCatching { context.startActivity(intent) }.isSuccess) return
    }
  }

  /** Erişilebilirlik listesini açar; destekleyen cihazlarda doğrudan Dijital Gardiyan satırına gider. */
  private fun openAccessibilitySettings() {
    val flat = ComponentName(context, GuardianAccessibilityService::class.java).flattenToString()
    val args = android.os.Bundle().apply { putString(":settings:fragment_args_key", flat) }
    val direct = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
      putExtra(":settings:fragment_args_key", flat)
      putExtra(":settings:show_fragment_args", args)
    }
    launchFirst(direct, Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS), Intent(Settings.ACTION_SETTINGS))
  }

  /**
   * Üç bağımsız kaynağı birlikte kontrol eder; tek bir Secure ayar satırına güvenmek
   * bazı cihazlarda (kısa bileşen adı, kullanıcı profili, geç yazılan ayar) yanlış
   * "kapalı" sonucu veriyordu:
   *  1) Servis süreci şu anda canlı mı (en güçlü kanıt),
   *  2) AccessibilityManager'ın etkin servis listesi,
   *  3) ENABLED_ACCESSIBILITY_SERVICES kaydı (kısa/tam ad eşleşmesi).
   */
  private fun isAccessibilityEnabled(): Boolean {
    if (GuardianAccessibilityService.isRunning()) return true

    val component = ComponentName(context, GuardianAccessibilityService::class.java)
    val am = context.getSystemService(Context.ACCESSIBILITY_SERVICE) as? android.view.accessibility.AccessibilityManager
    val listed = am?.getEnabledAccessibilityServiceList(android.accessibilityservice.AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
      ?.any { info ->
        val svc = info.resolveInfo?.serviceInfo ?: return@any false
        svc.packageName == context.packageName &&
          (svc.name == GuardianAccessibilityService::class.java.name ||
            svc.name.endsWith(".GuardianAccessibilityService"))
      }
    if (listed == true) return true

    val expectedFull = component.flattenToString()
    val expectedShort = component.flattenToShortString()
    val enabled = Settings.Secure.getString(
      context.contentResolver,
      Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
    ) ?: return false
    return enabled.split(':').any { entry ->
      entry.equals(expectedFull, ignoreCase = true) ||
        entry.equals(expectedShort, ignoreCase = true) ||
        (entry.contains(context.packageName, ignoreCase = true) &&
          entry.contains("GuardianAccessibilityService", ignoreCase = true))
    }
  }

  /** Bildirim izni (Android 13+) verilmiş mi? Ön plan servisi bildirimi için gerekir. */
  private fun notificationsAllowed(): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
    return context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) ==
      android.content.pm.PackageManager.PERMISSION_GRANTED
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
    val hidden = UsageSnapshot.hiddenPackages(context)

    // Birincil kaynak olay kaydıdır (Ayarlar > Dijital Denge ile aynı yöntem).
    // Olay kaydı o gün için tamamen boşsa (eski günler vb.) sistemin günlük istatistiğine düşülür.
    val resolvedApps = if (result.apps.isNotEmpty()) {
      result.apps.filter { it.packageName !in hidden }
    } else {
      val stats = runCatching {
        manager.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, dayStart, dayEnd)
      }.getOrDefault(emptyList())
      stats
        // Yalnızca bu güne ait kovalar; önceki günün kovası karışmasın.
        .filter { it.firstTimeStamp >= dayStart - 3_600_000L && it.firstTimeStamp < dayEnd }
        .filter { it.totalTimeInForeground >= 1_000L && it.packageName !in hidden }
        .groupBy { it.packageName }
        .map { (pkg, list) -> UsageAggregator.AppTotal(pkg, list.sumOf { it.totalTimeInForeground } / 1000L) }
        .sortedByDescending { it.seconds }
    }
    val totalSec = resolvedApps.sumOf { it.seconds }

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
