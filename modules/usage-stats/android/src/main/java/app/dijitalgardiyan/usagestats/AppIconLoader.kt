package app.dijitalgardiyan.usagestats

import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.util.Base64
import android.util.LruCache
import java.io.ByteArrayOutputStream

/**
 * Kurulu uygulamanın simgesini yerelden okur ve `data:` URI'ye çevirir.
 *
 * Görsel hiçbir yere yüklenmez; yalnızca cihaz içinde gösterilir. Simge
 * 96×96 piksele küçültülüp PNG olarak kodlanır (tipik boyut 3-8 KB), böylece
 * yüzlerce uygulama belleği şişirmez. Aynı paket için sonuç önbelleklenir.
 */
class AppIconLoader(private val packageManager: PackageManager) {

  private val cache = LruCache<String, String>(120)

  fun iconDataUri(packageName: String): String? {
    cache.get(packageName)?.let { return it }
    val uri = runCatching { load(packageName) }.getOrNull()
    if (uri != null) cache.put(packageName, uri)
    return uri
  }

  private fun load(packageName: String): String? {
    val drawable = packageManager.getApplicationIcon(packageName)
    val width = drawable.intrinsicWidth.takeIf { it > 0 } ?: SIZE
    val height = drawable.intrinsicHeight.takeIf { it > 0 } ?: SIZE
    val scale = minOf(SIZE.toFloat() / width, SIZE.toFloat() / height).coerceAtMost(1f)
    val w = (width * scale).toInt().coerceAtLeast(1)
    val h = (height * scale).toInt().coerceAtLeast(1)

    val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    drawable.setBounds(0, 0, w, h)
    drawable.draw(canvas)

    val out = ByteArrayOutputStream()
    bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
    bitmap.recycle()
    val encoded = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    return "data:image/png;base64,$encoded"
  }

  /** Uygulamanın Play/uygulama mağazası etiketi. */
  fun label(packageName: String): String? = runCatching {
    val info: ApplicationInfo = packageManager.getApplicationInfo(packageName, 0)
    packageManager.getApplicationLabel(info).toString()
  }.getOrNull()

  companion object {
    private const val SIZE = 96
  }
}
