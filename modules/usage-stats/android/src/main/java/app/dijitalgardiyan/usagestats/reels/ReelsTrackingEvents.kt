package app.dijitalgardiyan.usagestats.reels

/**
 * Native sayaçtan React Native'e giden olaylar. React Native kapalıyken dinleyici
 * yoktur; bu durumda olay üretimi sessizce yok sayılır ve arka plan sayımı
 * etkilenmez.
 */
object ReelsTrackingEvents {

  @Volatile
  var listener: ((String, Map<String, Any?>) -> Unit)? = null

  fun emitReelsCounted(totalToday: Int, confidence: Double, reason: String) {
    listener?.invoke(
      "onReelsCount",
      mapOf(
        "totalToday" to totalToday,
        "confidence" to confidence,
        "reason" to reason,
        "timestampMs" to System.currentTimeMillis(),
      ),
    )
  }

  fun emitTrackingState(inReels: Boolean, confidence: Double) {
    listener?.invoke(
      "onReelsState",
      mapOf(
        "inReels" to inReels,
        "confidence" to confidence,
        "timestampMs" to System.currentTimeMillis(),
      ),
    )
  }
}
