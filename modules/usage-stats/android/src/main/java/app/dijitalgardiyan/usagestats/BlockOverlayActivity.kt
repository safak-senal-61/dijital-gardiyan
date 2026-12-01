package app.dijitalgardiyan.usagestats

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

/**
 * Engellenen bir uygulama açıldığında ön plana gelen tam ekran kilit ekranı.
 * Kullanıcıyı ana ekrana yönlendirir; geri tuşuyla engelli uygulamaya dönülmez.
 */
class BlockOverlayActivity : Activity() {

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    renderContent(intent)
  }

  override fun onNewIntent(intent: Intent?) {
    super.onNewIntent(intent)
    if (intent != null) {
      setIntent(intent)
      renderContent(intent)
    }
  }

  private fun renderContent(intent: Intent) {
    val displayName = intent.getStringExtra(EXTRA_DISPLAY_NAME).orEmpty().ifBlank { "Uygulama" }
    val reason = intent.getStringExtra(EXTRA_REASON).orEmpty()

    val reasonText = when (reason) {
      LimitEvaluator.BlockReason.FOCUS.name ->
        "Odak oturumun şu anda aktif. Oturum bitene kadar bu uygulama kilitli."
      LimitEvaluator.BlockReason.SCHEDULE.name ->
        "Bu uygulama için belirlediğin zamanlanmış kilit penceresi şu anda aktif."
      LimitEvaluator.BlockReason.DAILY_LIMIT.name ->
        "Bugün için belirlediğin günlük kullanım sınırına ulaştın."
      else ->
        "Bu uygulama Dijital Gardiyan tarafından geçici olarak kilitlendi."
    }

    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setBackgroundColor(Color.parseColor("#FBF6F0"))
      setPadding(64, 64, 64, 64)
    }

    val badge = TextView(this).apply {
      text = "DİJİTAL GARDİYAN"
      textSize = 13f
      setTypeface(typeface, Typeface.BOLD)
      setTextColor(Color.parseColor("#5B4E42"))
      gravity = Gravity.CENTER
      setPadding(0, 0, 0, 16)
    }

    val title = TextView(this).apply {
      text = "$displayName Kilitli"
      textSize = 28f
      setTypeface(typeface, Typeface.BOLD)
      setTextColor(Color.parseColor("#241F1B"))
      gravity = Gravity.CENTER
      setPadding(0, 0, 0, 18)
    }

    val body = TextView(this).apply {
      text = reasonText
      textSize = 16f
      setTextColor(Color.parseColor("#5B4E42"))
      gravity = Gravity.CENTER
      setPadding(0, 0, 0, 36)
    }

    val homeButton = Button(this).apply {
      text = "Ana Ekrana Dön"
      textSize = 16f
      setTypeface(typeface, Typeface.BOLD)
      setTextColor(Color.WHITE)
      setBackgroundColor(Color.parseColor("#241F1B"))
      setPadding(48, 28, 48, 28)
      setOnClickListener { goHome() }
    }

    root.addView(badge)
    root.addView(title)
    root.addView(body)
    root.addView(homeButton)
    setContentView(root)
  }

  @Deprecated("Deprecated in Java")
  override fun onBackPressed() {
    goHome()
  }

  private fun goHome() {
    val home = Intent(Intent.ACTION_MAIN).apply {
      addCategory(Intent.CATEGORY_HOME)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK
    }
    startActivity(home)
    finish()
  }

  companion object {
    const val EXTRA_PACKAGE_NAME = "extra_package_name"
    const val EXTRA_DISPLAY_NAME = "extra_display_name"
    const val EXTRA_REASON = "extra_reason"
  }
}
