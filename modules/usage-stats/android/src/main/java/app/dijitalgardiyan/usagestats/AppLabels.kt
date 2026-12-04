package app.dijitalgardiyan.usagestats

import android.content.Context

/** Paket adını (com.instagram.android) kullanıcıya gösterilecek uygulama adına çevirir. */
object AppLabels {
  fun resolve(context: Context, pkg: String): String {
    if (pkg.isBlank()) return "Ana Ekran"
    runCatching {
      val pm = context.packageManager
      val label = pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
      if (label.isNotBlank() && label != pkg) return label
    }
    KNOWN_LABELS[pkg]?.let { return it }
    val last = pkg.substringAfterLast('.')
    return last.replaceFirstChar { it.uppercase() }
  }

  /** Paket adı çözülemezse kullanılan bilinen adlar. */
  private val KNOWN_LABELS = mapOf(
    "com.instagram.android" to "Instagram",
    "com.zhiliaoapp.musically" to "TikTok",
    "com.ss.android.ugc.trill" to "TikTok",
    "com.google.android.youtube" to "YouTube",
    "com.twitter.android" to "X",
    "com.facebook.katana" to "Facebook",
    "com.snapchat.android" to "Snapchat",
    "com.reddit.frontpage" to "Reddit",
  )
}
