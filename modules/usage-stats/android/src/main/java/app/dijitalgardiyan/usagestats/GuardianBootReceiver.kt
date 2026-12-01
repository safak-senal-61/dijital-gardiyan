package app.dijitalgardiyan.usagestats

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Cihaz yeniden başlatıldığında veya uygulama güncellendiğinde aktif limit/odak
 * kuralları varsa `GuardianMonitorService`'i yeniden başlatır.
 */
class GuardianBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val action = intent?.action ?: return
    if (action == Intent.ACTION_BOOT_COMPLETED || action == Intent.ACTION_MY_PACKAGE_REPLACED) {
      GuardianMonitorService.syncServiceState(context)
    }
  }
}
