package app.dijitalgardiyan.usagestats

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.TextView

/**
 * Sallama algılandığında ekranın üstünden açılan kompakt özet kartı.
 * `TYPE_ACCESSIBILITY_OVERLAY` kullanır: uygulama kapalıyken, ana ekranda
 * veya başka uygulamaların üzerindeyken çalışır ve ekstra overlay izni istemez.
 */
class TopPeekOverlay(private val service: AccessibilityService) {

  private val windowManager =
    service.getSystemService(Context.WINDOW_SERVICE) as? WindowManager
  private val handler = Handler(Looper.getMainLooper())
  private var currentView: View? = null

  private val autoHide = Runnable { dismiss() }

  data class CardData(
    val title: String,
    val usageLine: String,
    val lockLine: String,
    val socialLine: String,
  )

  fun show(data: CardData) {
    handler.post {
      dismissImmediate()
      val wm = windowManager ?: return@post
      val view = buildCardView(data)

      val overlayType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1) {
        WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY
      } else {
        @Suppress("DEPRECATION")
        WindowManager.LayoutParams.TYPE_SYSTEM_ALERT
      }

      val params = WindowManager.LayoutParams(
        WindowManager.LayoutParams.MATCH_PARENT,
        WindowManager.LayoutParams.WRAP_CONTENT,
        overlayType,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
          WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
        PixelFormat.TRANSLUCENT,
      ).apply {
        gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
        y = 72
      }

      runCatching {
        wm.addView(view, params)
        currentView = view
        handler.postDelayed(autoHide, AUTO_HIDE_MS)
      }
    }
  }

  fun dismiss() {
    handler.post { dismissImmediate() }
  }

  private fun dismissImmediate() {
    handler.removeCallbacks(autoHide)
    val existing = currentView ?: return
    currentView = null
    runCatching { windowManager?.removeViewImmediate(existing) }
  }

  private fun buildCardView(data: CardData): View {
    val outer = LinearLayout(service).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(32, 16, 32, 8)
    }

    val cardBg = GradientDrawable().apply {
      setColor(Color.parseColor("#FBF6F0"))
      cornerRadius = 36f
      setStroke(4, Color.parseColor("#241F1B"))
    }

    val card = LinearLayout(service).apply {
      orientation = LinearLayout.VERTICAL
      background = cardBg
      setPadding(40, 28, 40, 28)
      elevation = 16f
      setOnClickListener { dismiss() }
    }

    val header = TextView(service).apply {
      text = "DİJİTAL GARDİYAN · ${data.title}"
      textSize = 12f
      setTypeface(typeface, Typeface.BOLD)
      setTextColor(Color.parseColor("#5B4E42"))
    }

    val usageTv = TextView(service).apply {
      text = data.usageLine
      textSize = 18f
      setTypeface(typeface, Typeface.BOLD)
      setTextColor(Color.parseColor("#241F1B"))
      setPadding(0, 6, 0, 4)
    }

    val lockTv = TextView(service).apply {
      text = data.lockLine
      textSize = 14f
      setTextColor(Color.parseColor("#B45309"))
      setPadding(0, 2, 0, 4)
    }

    val socialTv = TextView(service).apply {
      text = data.socialLine
      textSize = 13f
      setTextColor(Color.parseColor("#5B4E42"))
    }

    card.addView(header)
    card.addView(usageTv)
    card.addView(lockTv)
    card.addView(socialTv)
    outer.addView(card)
    return outer
  }

  companion object {
    private const val AUTO_HIDE_MS = 4_500L
  }
}
