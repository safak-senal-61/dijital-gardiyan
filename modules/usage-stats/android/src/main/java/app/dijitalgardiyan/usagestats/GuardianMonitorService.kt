package app.dijitalgardiyan.usagestats

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import java.util.TimeZone

/**
 * Arka planda günlük kullanım toplamlarını periyodik olarak yenileyerek
 * `GuardianAccessibilityService`'in günlük limit kararlarını güncel tutar.
 */
class GuardianMonitorService : Service() {

  private val handler = Handler(Looper.getMainLooper())
  private val refreshTask = object : Runnable {
    override fun run() {
      refreshUsageSnapshot()
      if (GuardianPolicyStore.hasActiveProtection(this@GuardianMonitorService)) {
        handler.postDelayed(this, REFRESH_INTERVAL_MS)
      } else {
        stopSelf()
      }
    }
  }

  override fun onCreate() {
    super.onCreate()
    ensureChannel()
    startForeground(NOTIFICATION_ID, buildNotification())
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (!GuardianPolicyStore.hasActiveProtection(this)) {
      stopSelf()
      return START_NOT_STICKY
    }
    handler.removeCallbacks(refreshTask)
    handler.post(refreshTask)
    return START_STICKY
  }

  override fun onDestroy() {
    handler.removeCallbacks(refreshTask)
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  private fun refreshUsageSnapshot() {
    val usm = getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager ?: return
    val now = System.currentTimeMillis()
    val (start, end) = UsageAggregator.dayBounds(now, TimeZone.getDefault())
    val rawEvents = mutableListOf<Triple<String, Int, Long>>()
    runCatching {
      val events = usm.queryEvents(start, minOf(end, now))
      val event = UsageEvents.Event()
      while (events.hasNextEvent()) {
        events.getNextEvent(event)
        rawEvents.add(Triple(event.packageName ?: continue, event.eventType, event.timeStamp))
      }
      val day = UsageAggregator.aggregate(rawEvents, start, end, now)
      val map = if (day.apps.isNotEmpty()) {
        day.apps.associate { it.packageName to it.seconds }
      } else {
        usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, start, end)
          .orEmpty()
          .filter { it.totalTimeInForeground >= 1_000L }
          .groupBy { it.packageName }
          .mapValues { (_, list) -> list.maxOf { it.totalTimeInForeground } / 1000L }
      }
      GuardianPolicyStore.saveTodayUsageMap(this, map)
    }
  }

  private fun ensureChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val mgr = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    val channel = NotificationChannel(
      CHANNEL_ID,
      "Dijital Gardiyan Koruması",
      NotificationManager.IMPORTANCE_LOW,
    ).apply {
      description = "Uygulama limitleri ve odak koruması aktifken arka planda çalışır."
    }
    mgr.createNotificationChannel(channel)
  }

  private fun buildNotification(): Notification {
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(this, CHANNEL_ID)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(this)
    }
    return builder
      .setContentTitle("Dijital Gardiyan aktif")
      .setContentText("Uygulama sınırları ve odak koruması izleniyor.")
      .setSmallIcon(android.R.drawable.ic_lock_lock)
      .setOngoing(true)
      .build()
  }

  companion object {
    private const val CHANNEL_ID = "dijital_gardiyan_monitor"
    private const val NOTIFICATION_ID = 4107
    private const val REFRESH_INTERVAL_MS = 30_000L

    fun syncServiceState(context: Context) {
      val appCtx = context.applicationContext
      val serviceIntent = Intent(appCtx, GuardianMonitorService::class.java)
      if (GuardianPolicyStore.hasActiveProtection(appCtx)) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          appCtx.startForegroundService(serviceIntent)
        } else {
          appCtx.startService(serviceIntent)
        }
      } else {
        appCtx.stopService(serviceIntent)
      }
    }
  }
}
