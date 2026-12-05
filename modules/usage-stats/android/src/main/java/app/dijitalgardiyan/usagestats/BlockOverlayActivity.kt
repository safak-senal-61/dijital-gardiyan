package app.dijitalgardiyan.usagestats

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import app.dijitalgardiyan.usagestats.reels.LimitEnforcementService

/**
 * Engellenen bir uygulama açıldığında ön plana gelen tam ekran kilit ekranı.
 *
 * Geri sayım bir View'e bağlı `postDelayed` zinciriyle değil, etkinliğin
 * yaşam döngüsünden bağımsız tek bir `Handler` ile yürür. `onNewIntent` ile
 * yeniden çizim gelse bile aynı `endAtMs` üzerinden hesaplanır; böylece süre
 * 1:57/1:53 gibi takılı kalmaz ve sıfırda kilit açılır.
 */
class BlockOverlayActivity : Activity() {

  private val handler = Handler(Looper.getMainLooper())
  private var countdownTv: TextView? = null
  private var endAtMs = 0L
  private var rendered = false

  private val countdownTick = object : Runnable {
    override fun run() {
      val remaining = endAtMs - System.currentTimeMillis()
      if (remaining <= 0L) {
        countdownTv?.text = "Kalan 00:00"
        returnToApp()
        return
      }
      countdownTv?.text = "Kalan ${clock(remaining)}"
      // 250 ms: metin saniyede bir değişse de süre her çeyrek saniyede yeniden
      // hesaplanır; ekran yeniden çizilse bile geri sayım geri sarmaz.
      handler.postDelayed(this, 250L)
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    renderContent(intent)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    // Aynı kilit için gelen tekrar niyetlerinde ekranı baştan kurmak yerine
    // yalnızca zamanlayıcıyı tazele. Farklı bir kilit/bitiş varsa yeniden çiz.
    val nextEnd = resolveEndMs(intent)
    if (rendered && nextEnd > 0L && nextEnd == endAtMs && countdownTv != null) {
      startCountdown()
      return
    }
    renderContent(intent)
  }

  override fun onResume() {
    super.onResume()
    isVisible = true
    if (endAtMs > System.currentTimeMillis()) startCountdown()
  }

  override fun onPause() {
    isVisible = false
    handler.removeCallbacks(countdownTick)
    super.onPause()
  }

  override fun onDestroy() {
    isVisible = false
    handler.removeCallbacks(countdownTick)
    countdownTv = null
    super.onDestroy()
  }

  private fun resolveEndMs(intent: Intent): Long {
    val raw = intent.getLongExtra(EXTRA_END_MS, 0L)
    if (raw > System.currentTimeMillis()) return raw
    // Eski/eksik niyetlerde Reels molasının kalıcı bitişini kullan. Bu, ekran
    // yeniden açıldığında sayacın sıfırdan başlamasını engeller.
    if (intent.getStringExtra(EXTRA_REASON) == REASON_REELS_LIMIT) {
      return runCatching { LimitEnforcementService.snapshot(this).breakEndMs }.getOrDefault(0L)
    }
    return raw
  }

  private fun startCountdown() {
    handler.removeCallbacks(countdownTick)
    if (endAtMs <= System.currentTimeMillis()) return
    countdownTick.run()
  }

  private fun renderContent(intent: Intent) {
    handler.removeCallbacks(countdownTick)
    countdownTv = null
    rendered = false
    endAtMs = resolveEndMs(intent)

    val displayName = intent.getStringExtra(EXTRA_DISPLAY_NAME).orEmpty().ifBlank { "Uygulama" }
    val reason = intent.getStringExtra(EXTRA_REASON).orEmpty()
    val isReels = reason == REASON_REELS_LIMIT
    val reelsCount = intent.getIntExtra(EXTRA_REELS_COUNT, 0)
    val reelsLimit = intent.getIntExtra(EXTRA_REELS_LIMIT, 0)
    val breakMinutes = intent.getIntExtra(EXTRA_BREAK_MINUTES, 0)

    val reasonText = when {
      isReels -> buildString {
        append("Bugün ")
        append(if (reelsLimit > 0) "$reelsCount/$reelsLimit Reels izledin." else "$reelsCount Reels izledin.")
        append(" Günlük Reels limitine ulaştın.")
        if (breakMinutes > 0) append(" Şimdi $breakMinutes dakikalık zorunlu bir mola.")
        append(" Mola bitince Instagram'a dönebilirsin.")
      }
      reason == LimitEvaluator.BlockReason.FOCUS.name ->
        "Odak oturumun şu anda aktif. Oturum bitene kadar bu uygulama kilitli."
      reason == LimitEvaluator.BlockReason.SCHEDULE.name ->
        "Bu uygulama için belirlediğin zamanlanmış kilit penceresi şu anda aktif."
      reason == "CYCLE" ->
        "Belirlediğin kullanım süresi doldu. Kilit süresi bitince uygulama kendiliğinden açılacak."
      reason == LimitEvaluator.BlockReason.DAILY_LIMIT.name ->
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
      text = if (isReels) "Instagram Reels molası" else "$displayName Kilitli"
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

    // Kilit bu ekran açılırken dolmuşsa hiç gösterme; kullanıcı uygulamasında kalsın.
    if (endAtMs in 1L..System.currentTimeMillis()) {
      finish()
      return
    }

    if (endAtMs > System.currentTimeMillis()) {
      val countdown = TextView(this).apply {
        textSize = 30f
        setTypeface(typeface, Typeface.BOLD)
        setTextColor(Color.parseColor("#B45309"))
        gravity = Gravity.CENTER
        setPadding(0, 0, 0, 28)
      }
      countdownTv = countdown
      root.addView(countdown)
    }

    root.addView(homeButton)
    if (endAtMs > System.currentTimeMillis()) {
      root.addView(TextView(this).apply {
        text = "Süre dolunca bu uygulamaya geri döneceksin."
        textSize = 13f
        setTextColor(Color.parseColor("#5B4E42"))
        gravity = Gravity.CENTER
        setPadding(0, 20, 0, 0)
      })
    }

    val pkgName = intent.getStringExtra(EXTRA_PACKAGE_NAME).orEmpty()
    if (!isReels && GuardianPolicyStore.hasPin(this) && pkgName.isNotBlank()) {
      val pinInput = EditText(this).apply {
        hint = "Ebeveyn şifresi"
        inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD
        gravity = Gravity.CENTER
        setTextColor(Color.parseColor("#241F1B"))
        setHintTextColor(Color.parseColor("#8A7B6C"))
      }
      val status = TextView(this).apply {
        textSize = 13f
        setTextColor(Color.parseColor("#B91C1C"))
        gravity = Gravity.CENTER
      }
      val unlock = Button(this).apply {
        text = "Şifreyle aç (15 dk)"
        setOnClickListener {
          if (GuardianPolicyStore.verifyPin(this@BlockOverlayActivity, pinInput.text.toString())) {
            GuardianPolicyStore.grantBypass(this@BlockOverlayActivity, pkgName, System.currentTimeMillis() + 15 * 60_000L)
            val launch = packageManager.getLaunchIntentForPackage(pkgName)
            if (launch != null) startActivity(launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            finish()
          } else {
            status.text = "Şifre yanlış"
            pinInput.setText("")
          }
        }
      }
      val spacer = View(this)
      root.addView(spacer, LinearLayout.LayoutParams(1, 40))
      root.addView(pinInput, LinearLayout.LayoutParams(520, LinearLayout.LayoutParams.WRAP_CONTENT))
      root.addView(unlock)
      root.addView(status)
    }

    setContentView(root)
    rendered = true
    if (endAtMs > System.currentTimeMillis()) startCountdown()
  }

  @Deprecated("Deprecated in Java")
  override fun onBackPressed() {
    goHome()
  }

  /** Kilit ekranını kapatır; alttaki uygulama son durumuyla öne gelir. */
  private fun returnToApp() {
    handler.removeCallbacks(countdownTick)
    isVisible = false
    finish()
  }

  private fun goHome() {
    handler.removeCallbacks(countdownTick)
    val home = Intent(Intent.ACTION_MAIN).apply {
      addCategory(Intent.CATEGORY_HOME)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK
    }
    startActivity(home)
    finish()
  }

  private fun clock(remainingMs: Long): String {
    val totalSeconds = ((remainingMs.coerceAtLeast(0L) + 999L) / 1_000L)
    val h = totalSeconds / 3600L
    val m = (totalSeconds % 3600L) / 60L
    val s = totalSeconds % 60L
    return if (h > 0) "%d:%02d:%02d".format(h, m, s) else "%02d:%02d".format(m, s)
  }

  companion object {
    /** Kilit ekranı şu anda görünür mü? Servis, gereksiz "ana ekrana at" için bakar. */
    @Volatile
    var isVisible: Boolean = false
      private set

    const val EXTRA_PACKAGE_NAME = "extra_package_name"
    const val EXTRA_DISPLAY_NAME = "extra_display_name"
    const val EXTRA_REASON = "extra_reason"
    const val EXTRA_END_MS = "extra_end_ms"
    const val EXTRA_REELS_COUNT = "extra_reels_count"
    const val EXTRA_REELS_LIMIT = "extra_reels_limit"
    const val EXTRA_BREAK_MINUTES = "extra_break_minutes"
    const val REASON_REELS_LIMIT = "REELS_LIMIT"
  }
}
