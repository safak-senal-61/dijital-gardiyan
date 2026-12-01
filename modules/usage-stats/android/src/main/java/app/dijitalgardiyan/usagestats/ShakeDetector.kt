package app.dijitalgardiyan.usagestats

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import kotlin.math.sqrt

/**
 * Düşük güçlü ivmeölçer tabanlı sallama algılayıcı.
 * Yanlış tetiklemeleri önlemek için 2.3g eşiği ve 2 saniye soğuma süresi uygular.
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

  fun start() {
    if (registered || accelerometer == null) return
    registered = sensorManager?.registerListener(
      this,
      accelerometer,
      SensorManager.SENSOR_DELAY_UI,
    ) ?: false
  }

  fun stop() {
    if (!registered) return
    sensorManager?.unregisterListener(this)
    registered = false
  }

  override fun onSensorChanged(event: SensorEvent?) {
    if (event == null || event.sensor.type != Sensor.TYPE_ACCELEROMETER) return
    val gx = event.values[0] / SensorManager.GRAVITY_EARTH
    val gy = event.values[1] / SensorManager.GRAVITY_EARTH
    val gz = event.values[2] / SensorManager.GRAVITY_EARTH
    val gForce = sqrt(gx * gx + gy * gy + gz * gz)
    if (gForce < SHAKE_THRESHOLD_G) return

    val now = System.currentTimeMillis()
    if (now - lastShakeAtMs < SHAKE_COOLDOWN_MS) return
    lastShakeAtMs = now
    onShake()
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {
    // İvmeölçer doğruluk değişiminde işlem gerekmiyor.
  }

  companion object {
    private const val SHAKE_THRESHOLD_G = 2.3f
    private const val SHAKE_COOLDOWN_MS = 2_000L
  }
}
