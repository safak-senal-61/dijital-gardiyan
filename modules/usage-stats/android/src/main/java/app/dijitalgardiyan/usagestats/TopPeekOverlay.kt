package app.dijitalgardiyan.usagestats

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.text.TextUtils
import android.util.TypedValue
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
 *
 * Kart 5 saniye sonra kendiliğinden kapanır. Kullanıcı "Sabitle" düğmesine
 * basarsa kapanma durur ve kart "Kapat" ile kapatılana kadar ekranda kalır.
 * Kalan kilit süresi her saniye canlı güncellenir.
 */
class TopPeekOverlay(private val service: AccessibilityService) {

  private val windowManager =
    service.getSystemService(Context.WINDOW_SERVICE) as? WindowManager
  private val handler = Handler(Looper.getMainLooper())
  private var currentView: View? = null
  private var pinned = false
  private var provider: (() -> CardData)? = null

  private var titleTv: TextView? = null
  private var usageTv: TextView? = null
  private var lockTv: TextView? = null
  private var socialTv: TextView? = null
  private var pinTv: TextView? = null

  private val autoHide = Runnable { if (!pinned) dismissImmediate() }
  private val ticker = object : Runnable {
    override fun run() {
      if (currentView == null) return
      bind()
      handler.postDelayed(this, 1_000L)
    }
  }

  data class CardData(
    val title: String,
    val usageLine: String,
    val lockLine: String,
    val socialLine: String,
    /** Kilit/geri sayım varken kart daha uzun açık kalır. */
    val holdOpen: Boolean = false,
  )

  fun show(dataProvider: () -> CardData) {
    handler.post {
      dismissImmediate()
      val wm = windowManager ?: return@post
      provider = dataProvider
      pinned = false
      val view = buildCardView()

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
          WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
          WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
        PixelFormat.TRANSLUCENT,
      ).apply {
        gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
        y = 72
      }

      fun attach() {
        currentView = view
        val data = bind()
        handler.postDelayed(
          autoHide,
          if (data?.holdOpen == true) AUTO_HIDE_LOCK_MS else AUTO_HIDE_MS,
        )
        handler.postDelayed(ticker, 1_000L)
      }

      val added = runCatching { wm.addView(view, params) }.isSuccess
      if (added) {
        attach()
      } else {
        // Pencere yöneticisi kısa süreli meşgulse bir kez daha dene.
        handler.postDelayed({
          if (currentView != null) return@postDelayed
          runCatching { wm.addView(view, params) }
            .onSuccess { attach() }
        }, 300L)
      }
    }
  }

  fun dismiss() {
    handler.post { dismissImmediate() }
  }

  private fun dismissImmediate() {
    handler.removeCallbacks(autoHide)
    handler.removeCallbacks(ticker)
    pinned = false
    val existing = currentView ?: return
    currentView = null
    runCatching { windowManager?.removeViewImmediate(existing) }
  }

  private fun bind(): CardData? {
    val data = runCatching { provider?.invoke() }.getOrNull() ?: return null
    titleTv?.text = "DİJİTAL GARDİYAN · ${data.title}"
    usageTv?.text = data.usageLine
    lockTv?.text = data.lockLine
    socialTv?.text = data.socialLine
    pinTv?.text = if (pinned) "Sabitlendi" else "Sabitle"
    pinTv?.background = pill(if (pinned) "#241F1B" else "#EFE6DA")
    pinTv?.setTextColor(Color.parseColor(if (pinned) "#FBF6F0" else "#241F1B"))
    return data
  }

  private fun pill(fill: String) = GradientDrawable().apply {
    setColor(Color.parseColor(fill))
    cornerRadius = 40f
    setStroke(3, Color.parseColor("#241F1B"))
  }

  private fun button(label: String, onClick: () -> Unit) = TextView(service).apply {
    text = label
    setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
    setTypeface(typeface, Typeface.BOLD)
    setTextColor(Color.parseColor("#241F1B"))
    gravity = Gravity.CENTER
    setPadding(dp(18), dp(10), dp(18), dp(10))
    minHeight = dp(48)
    background = pill("#EFE6DA")
    isClickable = true
    isFocusable = true
    setOnClickListener { onClick() }
  }

  private fun dp(value: Int): Int =
    (value * service.resources.displayMetrics.density).toInt()

  private fun buildCardView(): View {
    val outer = LinearLayout(service).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(16), dp(12), dp(16), dp(8))
    }

    val cardBg = GradientDrawable().apply {
      setColor(Color.parseColor("#FBF6F0"))
      cornerRadius = 36f
      setStroke(4, Color.parseColor("#241F1B"))
    }

    val card = LinearLayout(service).apply {
      orientation = LinearLayout.VERTICAL
      background = cardBg
      setPadding(dp(20), dp(16), dp(20), dp(14))
      elevation = 16f
    }

    titleTv = TextView(service).apply {
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
      setTypeface(typeface, Typeface.BOLD)
      setTextColor(Color.parseColor("#5B4E42"))
      maxLines = 1
      ellipsize = TextUtils.TruncateAt.END
    }
    usageTv = TextView(service).apply {
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
      setTypeface(typeface, Typeface.BOLD)
      setTextColor(Color.parseColor("#241F1B"))
      setPadding(0, dp(6), 0, dp(4))
      maxLines = 3
      ellipsize = TextUtils.TruncateAt.END
    }
    lockTv = TextView(service).apply {
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
      setTextColor(Color.parseColor("#B45309"))
      setPadding(0, dp(4), 0, dp(4))
      maxLines = 6
      ellipsize = TextUtils.TruncateAt.END
    }
    socialTv = TextView(service).apply {
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
      setTextColor(Color.parseColor("#5B4E42"))
      maxLines = 3
      ellipsize = TextUtils.TruncateAt.END
    }

    val actions = LinearLayout(service).apply {
      orientation = LinearLayout.HORIZONTAL
      setPadding(0, dp(12), 0, 0)
      gravity = Gravity.CENTER_VERTICAL
    }
    val pin = button("Sabitle") {
      pinned = !pinned
      handler.removeCallbacks(autoHide)
      if (!pinned) handler.postDelayed(autoHide, AUTO_HIDE_MS)
      bind()
    }
    pinTv = pin
    val close = button("Kapat") { dismiss() }
    actions.addView(
      pin,
      LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
        marginEnd = dp(10)
      },
    )
    actions.addView(close, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))

    card.addView(titleTv)
    card.addView(usageTv)
    card.addView(lockTv)
    card.addView(socialTv)
    card.addView(actions)
    outer.addView(card)
    return outer
  }

  companion object {
    private const val AUTO_HIDE_MS = 5_000L
    private const val AUTO_HIDE_LOCK_MS = 15_000L
  }
}
