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
      tickCycles()
      refreshUsageSnapshot()
      if (GuardianPolicyStore.hasActiveProtection(this@GuardianMonitorService)) {
        handler.postDelayed(this, if (hasCycles()) CYCLE_INTERVAL_MS else REFRESH_INTERVAL_MS)
      } else {
        stopSelf()
      }
    }
  }

  private fun hasCycles(): Boolean = runCatching { CycleEngine.load(this).isNotEmpty() }.getOrDefault(false)

  /**
   * Döngüleri burada da işletiyoruz: erişilebilirlik servisi ölmüş ya da geçici
   * olarak durmuş olsa bile sayaç doğru ilerlesin. CycleEngine zaman tabanlı
   * çalıştığı için iki yerden tetiklenmesi süreyi iki kez saymaz.
   */
  private fun tickCycles() {
    if (!hasCycles()) return
    runCatching {
      val fg = UsageSnapshot.currentForeground(this)?.first
      CycleEngine.tick(this, fg, System.currentTimeMillis())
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
    runCatching { GuardianPolicyStore.saveTodayUsageMap(this, UsageSnapshot.todayMap(this)) }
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
      .setContentText("Uygulama kilitleri ve sallama kartı çalışıyor.")
      .setSmallIcon(android.R.drawable.ic_lock_lock)
      .setOngoing(true)
      .build()
  }

  companion object {
    private const val CHANNEL_ID = "dijital_gardiyan_monitor"
    private const val NOTIFICATION_ID = 4107
    private const val REFRESH_INTERVAL_MS = 30_000L
    private const val CYCLE_INTERVAL_MS = 5_000L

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
