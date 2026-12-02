package app.dijitalgardiyan.usagestats

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import kotlin.math.sqrt

/**
 * İvmeölçer tabanlı sallama algılayıcı. Tek bir örnek yerine kısa pencerede
 * en az iki güçlü sarsıntı arar; böylece hafif ama gerçek sallamalar da yakalanır.
 */
class ShakeDetector(
  context: Context,
  private val onShake: () -> Unit,
) : SensorEventListener {

  private val sensorManager =
    context.applicationContext.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
  private val accelerometer: Sensor? =
    sensorManager?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)

  private var registered = false
  private var lastShakeAtMs = 0L
  private var firstPeakAtMs = 0L
  private var lastPeakAtMs = 0L
  private var peaks = 0

  fun start() {
    if (registered || accelerometer == null) return
    registered = sensorManager?.registerListener(this, accelerometer, SensorManager.SENSOR_DELAY_GAME) ?: false
  }

  fun stop() {
    if (!registered) return
    sensorManager?.unregisterListener(this)
    registered = false
    peaks = 0
  }

  override fun onSensorChanged(event: SensorEvent?) {
    if (event == null || event.sensor.type != Sensor.TYPE_ACCELEROMETER) return
    val gx = event.values[0] / SensorManager.GRAVITY_EARTH
    val gy = event.values[1] / SensorManager.GRAVITY_EARTH
    val gz = event.values[2] / SensorManager.GRAVITY_EARTH
    val gForce = sqrt(gx * gx + gy * gy + gz * gz)
    if (gForce < PEAK_G) return

    val now = System.currentTimeMillis()
    if (now - lastShakeAtMs < COOLDOWN_MS) return
    if (now - lastPeakAtMs < 70L) return // aynı sarsıntının ardışık örnekleri
    if (peaks == 0 || now - firstPeakAtMs > WINDOW_MS) {
      peaks = 0
      firstPeakAtMs = now
    }
    peaks += 1
    lastPeakAtMs = now
    if (peaks >= 2) {
      peaks = 0
      lastShakeAtMs = now
      onShake()
    }
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

  companion object {
    // Eşik 1.8g idi; birçok cihazda nazik sallamalar bunun altında kalıyordu.
    private const val PEAK_G = 1.55f
    private const val WINDOW_MS = 800L
    private const val COOLDOWN_MS = 1_200L
  }
}
