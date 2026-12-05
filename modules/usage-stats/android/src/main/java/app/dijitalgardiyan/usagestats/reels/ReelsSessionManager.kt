package app.dijitalgardiyan.usagestats.reels

import android.content.Context

/**
 * Reels izleme oturumları. Süre yalnızca Reels ekranı görünürken birikir;
 * uygulamadan çıkışta veya ekran kapanınca oturum kapatılır. Veritabanına her
 * saniye değil, 15 saniyede bir ve oturum kapanışında yazılır.
 */
object ReelsSessionManager {

  private var sessionId = 0L
  private var date = ""
  private var startMs = 0L
  private var lastActiveMs = 0L
  private var activeMs = 0L
  private var reelsCount = 0
  private var lastFlushMs = 0L
  private var lastTickMs = 0L

  @Synchronized
  fun onReelsActive(context: Context, inReels: Boolean, nowMs: Long) {
    if (inReels) {
      val today = ReelsDate.key(nowMs)
      // Gece yarısını geçen kesintisiz oturum eski güne yazılmaya devam
      // etmemeli; yeni gün yeni oturum ve yeni günlük satır açar.
      if (sessionId > 0L && date != today) end(context, nowMs)
      if (sessionId <= 0L) {
        val dao = ReelsRepository.dao(context)
        // Süreç ölmüşse açık kalan oturumları kapat; süre uydurmayız.
        dao.closeStaleSessions(today, nowMs - ReelsDetectionConfig().sessionIdleMs)
        date = today
        startMs = nowMs
        activeMs = 0L
        reelsCount = 0
        lastFlushMs = nowMs
        lastTickMs = nowMs
        sessionId = dao.startSession(today, nowMs)
        lastWrittenMs = 0L
      }
      val delta = if (lastTickMs > 0L) (nowMs - lastTickMs).coerceIn(0L, 4_000L) else 0L
      if (delta > 0L) activeMs += delta
      lastTickMs = nowMs
      lastActiveMs = nowMs
      if (nowMs - lastFlushMs >= FLUSH_INTERVAL_MS) flush(context, nowMs, close = false)
      return
    }

    if (sessionId > 0L) {
      if (lastActiveMs > 0L && nowMs - lastActiveMs < ReelsDetectionConfig().sessionIdleMs) {
        // Yorum/profil gibi kısa araya girişler oturumu hemen bitirmez.
        // lastTick ilerletilmezse Reels'e dönüşte aradaki boşluk süreye eklenir.
        lastTickMs = nowMs
        return
      }
      end(context, nowMs)
    }
  }

  @Synchronized
  fun onReel(context: Context, nowMs: Long) {
    if (sessionId > 0L && date != ReelsDate.key(nowMs)) end(context, nowMs)
    if (sessionId <= 0L) onReelsActive(context, true, nowMs)
    if (sessionId <= 0L) return
    reelsCount++
    lastActiveMs = nowMs
    if (nowMs - lastFlushMs >= FLUSH_INTERVAL_MS) flush(context, nowMs, close = false)
  }

  @Synchronized
  fun end(context: Context, nowMs: Long) {
    if (sessionId <= 0L) return
    flush(context, nowMs, close = true)
    sessionId = 0L
    date = ""
    startMs = 0L
    lastActiveMs = 0L
    activeMs = 0L
    reelsCount = 0
    lastFlushMs = 0L
    lastTickMs = 0L
    lastWrittenMs = 0L
  }

  private fun flush(context: Context, nowMs: Long, close: Boolean) {
    if (sessionId <= 0L) return
    val end = if (close) nowMs else 0L
    runCatching {
      ReelsRepository.dao(context).updateSession(sessionId, end, reelsCount, activeMs)
      // Süre, oturumun ait olduğu güne yazılır. Gece yarısını geçen oturum
      // kapatılırken geçen son parça da eski güne eklenir; geçmiş bozulmaz.
      val lastWritten = lastWrittenMs
      val delta = (activeMs - lastWritten).coerceAtLeast(0L)
      if (delta > 0L && date.isNotBlank()) {
        ReelsRepository.dao(context).addReelsDuration(date, delta, nowMs)
        lastWrittenMs = activeMs
      }
    }
    lastFlushMs = nowMs
  }

  private var lastWrittenMs = 0L

  private const val FLUSH_INTERVAL_MS = 15_000L
}
