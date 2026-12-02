package app.dijitalgardiyan.usagestats

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * "Kullanım sonrası kilit" döngüsü: uygulama X dakika kullanılınca Y dakika kilitlenir,
 * süre dolunca otomatik açılır ve sayaç sıfırdan başlar.
 *
 * Sayaç artık çağıranın verdiği "geçen süre"ye değil, cihaz saatine ve kayıtlı
 * son görülme anına dayanıyor. Böylece erişilebilirlik servisi bir süre kapalı
 * kalsa bile süre kaybolmuyor; birden fazla yerden (erişilebilirlik servisi ve
 * ön plan servisi) tetiklense bile aynı saniyeler iki kez sayılmıyor.
 */
object CycleEngine {

  data class Cycle(
    val pkg: String,
    val useSec: Long,
    val lockSec: Long,
    val usedSec: Long,
    val lockedUntilMs: Long,
    /** Bu uygulamanın en son ön planda görüldüğü an (0 = şu an ön planda değil). */
    val lastSeenMs: Long = 0L,
  )

  private const val PREFS = "dijital_gardiyan_cycles_v1"
  private const val KEY = "cycles_json"

  /** Bir kerede sayılabilecek en uzun süre: telefon uykuya daldıysa şişmesin. */
  private const val MAX_STEP_MS = 5 * 60 * 1000L

  private fun prefs(c: Context) = c.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  @Synchronized
  fun load(c: Context): List<Cycle> {
    val raw = prefs(c).getString(KEY, null) ?: return emptyList()
    return runCatching {
      val arr = JSONArray(raw)
      buildList {
        for (i in 0 until arr.length()) {
          val o = arr.optJSONObject(i) ?: continue
          add(
            Cycle(
              o.optString("pkg"),
              o.optLong("useSec"),
              o.optLong("lockSec"),
              o.optLong("usedSec"),
              o.optLong("lockedUntilMs"),
              o.optLong("lastSeenMs"),
            ),
          )
        }
      }
    }.getOrDefault(emptyList())
  }

  @Synchronized
  fun save(c: Context, list: List<Cycle>) {
    val arr = JSONArray()
    list.forEach {
      arr.put(
        JSONObject().put("pkg", it.pkg).put("useSec", it.useSec).put("lockSec", it.lockSec)
          .put("usedSec", it.usedSec).put("lockedUntilMs", it.lockedUntilMs).put("lastSeenMs", it.lastSeenMs),
      )
    }
    prefs(c).edit().putString(KEY, arr.toString()).apply()
  }

  @Synchronized
  fun upsert(c: Context, pkgs: List<String>, useSec: Long, lockSec: Long) {
    val current = load(c).filter { it.pkg !in pkgs }.toMutableList()
    pkgs.forEach { current.add(Cycle(it, useSec, lockSec, 0L, 0L, 0L)) }
    save(c, current)
  }

  @Synchronized
  fun remove(c: Context, pkg: String?) {
    save(c, if (pkg == null) emptyList() else load(c).filter { it.pkg != pkg })
  }

  @Synchronized
  fun resetPackage(c: Context, pkg: String) {
    save(c, load(c).map { if (it.pkg == pkg) it.copy(usedSec = 0L, lockedUntilMs = 0L, lastSeenMs = 0L) else it })
  }

  /**
   * Ön plandaki paket döngüdeyse kullanım süresini işler, limit dolunca kilidi
   * başlatır, kilit süresi bitince açar. Ön plandaki paket şu an kilitliyse
   * kilit bitiş zamanını (ms) döndürür.
   */
  @Synchronized
  fun tick(c: Context, fgPkg: String?, nowMs: Long, dtSec: Long = 0L): Long? {
    val list = load(c)
    if (list.isEmpty()) return null
    var changed = false
    var lockedUntil: Long? = null
    val next = list.map { cy ->
      var cur = cy
      if (cur.lockedUntilMs > 0L && nowMs >= cur.lockedUntilMs) {
        cur = cur.copy(lockedUntilMs = 0L, usedSec = 0L, lastSeenMs = 0L); changed = true
      }
      if (fgPkg == cur.pkg && cur.lockedUntilMs == 0L) {
        val delta = if (dtSec > 0L) {
          dtSec * 1000L
        } else if (cur.lastSeenMs > 0L) {
          (nowMs - cur.lastSeenMs).coerceIn(0L, MAX_STEP_MS)
        } else {
          0L
        }
        if (delta > 0L) {
          val used = cur.usedSec + delta / 1000L
          cur = if (used >= cur.useSec) {
            cur.copy(usedSec = 0L, lockedUntilMs = nowMs + cur.lockSec * 1000L, lastSeenMs = nowMs)
          } else {
            cur.copy(usedSec = used, lastSeenMs = nowMs)
          }
          changed = true
        } else if (cur.lastSeenMs == 0L) {
          cur = cur.copy(lastSeenMs = nowMs); changed = true
        }
      } else if (fgPkg != cur.pkg && cur.lastSeenMs != 0L) {
        cur = cur.copy(lastSeenMs = 0L); changed = true
      }
      if (fgPkg == cy.pkg && cur.lockedUntilMs > nowMs) lockedUntil = cur.lockedUntilMs
      cur
    }
    if (changed) save(c, next)
    return lockedUntil
  }

  fun describe(c: Context, pkg: String, nowMs: Long): String? {
    val cy = load(c).firstOrNull { it.pkg == pkg } ?: return null
    return if (cy.lockedUntilMs > nowMs) {
      "Kilitli · açılmasına ${clock((cy.lockedUntilMs - nowMs) / 1000L)}"
    } else {
      val rem = (cy.useSec - cy.usedSec).coerceAtLeast(0L)
      "Kalan kullanım ${clock(rem)} · sonra ${cy.lockSec / 60L} dk kilit"
    }
  }

  fun clock(seconds: Long): String {
    val s = seconds.coerceAtLeast(0L)
    val h = s / 3600L; val m = (s % 3600L) / 60L; val sec = s % 60L
    return if (h > 0) "%d:%02d:%02d".format(h, m, sec) else "%02d:%02d".format(m, sec)
  }
}
