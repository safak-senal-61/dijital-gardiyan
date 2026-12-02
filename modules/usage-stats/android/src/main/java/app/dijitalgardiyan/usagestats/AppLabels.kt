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
    SocialStatsStore.socialPackages[pkg]?.let { return it }
    val last = pkg.substringAfterLast('.')
    return last.replaceFirstChar { it.uppercase() }
  }
}
