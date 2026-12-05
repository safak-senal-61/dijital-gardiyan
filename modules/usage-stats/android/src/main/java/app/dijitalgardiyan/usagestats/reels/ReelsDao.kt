package app.dijitalgardiyan.usagestats.reels

import android.content.ContentValues
import android.content.Context
import android.database.Cursor

/** Reels veritabanına erişen ince DAO. Tüm yazımlar kısa transaction'lardır. */
class ReelsDao(context: Context) {

  private val helper = ReelsDatabase.get(context)

  @Synchronized
  fun daily(date: String): ReelsDailyStats? =
    helper.readableDatabase.query(
      ReelsDatabase.TABLE_DAILY,
      DAILY_COLUMNS,
      "date = ?",
      arrayOf(date),
      null,
      null,
      null,
    ).use { cursor -> if (cursor.moveToFirst()) cursor.toDaily() else null }

  @Synchronized
  fun ensureDaily(date: String, nowMs: Long): ReelsDailyStats {
    helper.writableDatabase.execSQL(
      "INSERT OR IGNORE INTO ${ReelsDatabase.TABLE_DAILY} " +
        "(date, total_reels, instagram_ms, reels_ms, session_count, created_at, updated_at) " +
        "VALUES (?, 0, 0, 0, 0, ?, ?)",
      arrayOf(date, nowMs, nowMs),
    )
    return daily(date) ?: ReelsDailyStats(date = date, createdAtMs = nowMs, updatedAtMs = nowMs)
  }

  @Synchronized
  fun incrementReel(date: String, nowMs: Long): ReelsDailyStats {
    ensureDaily(date, nowMs)
    val db = helper.writableDatabase
    db.beginTransaction()
    try {
      db.execSQL(
        "UPDATE ${ReelsDatabase.TABLE_DAILY} SET total_reels = total_reels + 1, updated_at = ? WHERE date = ?",
        arrayOf(nowMs, date),
      )
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
    }
    return daily(date) ?: ReelsDailyStats(date = date, totalReels = 1, createdAtMs = nowMs, updatedAtMs = nowMs)
  }

  @Synchronized
  fun addReelsDuration(date: String, deltaMs: Long, nowMs: Long) {
    if (deltaMs <= 0L) return
    ensureDaily(date, nowMs)
    helper.writableDatabase.execSQL(
      "UPDATE ${ReelsDatabase.TABLE_DAILY} SET reels_ms = reels_ms + ?, updated_at = ? WHERE date = ?",
      arrayOf(deltaMs, nowMs, date),
    )
  }

  @Synchronized
  fun setInstagramDuration(date: String, durationMs: Long, nowMs: Long) {
    ensureDaily(date, nowMs)
    helper.writableDatabase.execSQL(
      "UPDATE ${ReelsDatabase.TABLE_DAILY} SET instagram_ms = ?, updated_at = ? WHERE date = ?",
      arrayOf(durationMs.coerceAtLeast(0L), nowMs, date),
    )
  }

  @Synchronized
  fun incrementSessionCount(date: String, nowMs: Long) {
    ensureDaily(date, nowMs)
    helper.writableDatabase.execSQL(
      "UPDATE ${ReelsDatabase.TABLE_DAILY} SET session_count = session_count + 1, updated_at = ? WHERE date = ?",
      arrayOf(nowMs, date),
    )
  }

  @Synchronized
  fun startSession(date: String, nowMs: Long): Long {
    ensureDaily(date, nowMs)
    val values = ContentValues().apply {
      put("date", date)
      put("start_ms", nowMs)
      put("end_ms", 0L)
      put("reels_count", 0)
      put("duration_ms", 0L)
    }
    val id = helper.writableDatabase.insert(ReelsDatabase.TABLE_SESSIONS, null, values)
    if (id > 0) incrementSessionCount(date, nowMs)
    return id
  }

  @Synchronized
  fun updateSession(id: Long, endMs: Long, reelsCount: Int, durationMs: Long): Boolean {
    if (id <= 0L) return false
    val values = ContentValues().apply {
      put("end_ms", endMs.coerceAtLeast(0L))
      put("reels_count", reelsCount.coerceAtLeast(0))
      put("duration_ms", durationMs.coerceAtLeast(0L))
    }
    return helper.writableDatabase.update(
      ReelsDatabase.TABLE_SESSIONS,
      values,
      "id = ?",
      arrayOf(id.toString()),
    ) > 0
  }

  @Synchronized
  fun closeStaleSessions(date: String, beforeMs: Long): Int =
    helper.writableDatabase.update(
      ReelsDatabase.TABLE_SESSIONS,
      ContentValues().apply { put("end_ms", beforeMs) },
      "date = ? AND end_ms = 0 AND start_ms < ?",
      arrayOf(date, beforeMs.toString()),
    )

  @Synchronized
  fun sessions(date: String, limit: Int = 50): List<ReelsSession> =
    helper.readableDatabase.query(
      ReelsDatabase.TABLE_SESSIONS,
      SESSION_COLUMNS,
      "date = ?",
      arrayOf(date),
      null,
      null,
      "start_ms DESC",
      limit.toString(),
    ).use { cursor ->
      buildList {
        while (cursor.moveToNext()) add(cursor.toSession())
      }
    }

  @Synchronized
  fun points(dateKeys: List<String>): Map<String, ReelsDailyPoint> {
    if (dateKeys.isEmpty()) return emptyMap()
    val placeholders = dateKeys.joinToString(",") { "?" }
    return helper.readableDatabase.query(
      ReelsDatabase.TABLE_DAILY,
      arrayOf("date", "total_reels", "reels_ms"),
      "date IN ($placeholders)",
      dateKeys.toTypedArray(),
      null,
      null,
      "date ASC",
    ).use { cursor ->
      buildMap {
        while (cursor.moveToNext()) {
          val date = cursor.getString(0) ?: continue
          put(date, ReelsDailyPoint(date, cursor.getInt(1), cursor.getLong(2)))
        }
      }
    }
  }

  @Synchronized
  fun monthPoints(monthPrefix: String): Map<String, ReelsDailyPoint> =
    helper.readableDatabase.query(
      ReelsDatabase.TABLE_DAILY,
      arrayOf("date", "total_reels", "reels_ms"),
      "date LIKE ?",
      arrayOf("$monthPrefix%"),
      null,
      null,
      "date ASC",
    ).use { cursor ->
      buildMap {
        while (cursor.moveToNext()) {
          val date = cursor.getString(0) ?: continue
          put(date, ReelsDailyPoint(date, cursor.getInt(1), cursor.getLong(2)))
        }
      }
    }

  @Synchronized
  fun sessionCount(dateKeys: List<String>): Int {
    if (dateKeys.isEmpty()) return 0
    val placeholders = dateKeys.joinToString(",") { "?" }
    return helper.readableDatabase.rawQuery(
      "SELECT COUNT(*) FROM ${ReelsDatabase.TABLE_SESSIONS} WHERE date IN ($placeholders)",
      dateKeys.toTypedArray(),
    ).use { cursor -> if (cursor.moveToFirst()) cursor.getInt(0) else 0 }
  }

  @Synchronized
  fun sessionCountForMonth(monthPrefix: String): Int =
    helper.readableDatabase.rawQuery(
      "SELECT COUNT(*) FROM ${ReelsDatabase.TABLE_SESSIONS} WHERE date LIKE ?",
      arrayOf("$monthPrefix%"),
    ).use { cursor -> if (cursor.moveToFirst()) cursor.getInt(0) else 0 }

  @Synchronized
  fun insertLog(timestampMs: Long, eventType: String, confidence: Double, result: String) {
    helper.writableDatabase.insert(
      ReelsDatabase.TABLE_LOG,
      null,
      ContentValues().apply {
        put("timestamp", timestampMs)
        put("event_type", eventType.take(64))
        put("confidence", confidence.coerceIn(0.0, 1.0))
        put("result", result.take(160))
      },
    )
  }

  @Synchronized
  fun recentLogs(limit: Int): List<ReelsDetectionLog> =
    helper.readableDatabase.query(
      ReelsDatabase.TABLE_LOG,
      arrayOf("id", "timestamp", "event_type", "confidence", "result"),
      null,
      null,
      null,
      null,
      "timestamp DESC",
      limit.coerceIn(1, 200).toString(),
    ).use { cursor ->
      buildList {
        while (cursor.moveToNext()) add(cursor.toLog())
      }
    }

  @Synchronized
  fun pruneLogs(maxRows: Int) {
    helper.writableDatabase.execSQL(
      "DELETE FROM ${ReelsDatabase.TABLE_LOG} WHERE id NOT IN " +
        "(SELECT id FROM ${ReelsDatabase.TABLE_LOG} ORDER BY timestamp DESC LIMIT ?)",
      arrayOf(maxRows.coerceAtLeast(50)),
    )
  }

  @Synchronized
  fun resetDate(date: String, nowMs: Long) {
    val db = helper.writableDatabase
    db.beginTransaction()
    try {
      ensureDaily(date, nowMs)
      db.execSQL(
        "UPDATE ${ReelsDatabase.TABLE_DAILY} SET total_reels = 0, reels_ms = 0, session_count = 0, updated_at = ? WHERE date = ?",
        arrayOf(nowMs, date),
      )
      db.delete(ReelsDatabase.TABLE_SESSIONS, "date = ?", arrayOf(date))
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
    }
  }

  private fun Cursor.toDaily(): ReelsDailyStats = ReelsDailyStats(
    date = getString(0) ?: "",
    totalReels = getInt(1),
    instagramDurationMs = getLong(2),
    reelsDurationMs = getLong(3),
    sessionCount = getInt(4),
    createdAtMs = getLong(5),
    updatedAtMs = getLong(6),
  )

  private fun Cursor.toSession(): ReelsSession = ReelsSession(
    id = getLong(0),
    date = getString(1) ?: "",
    startMs = getLong(2),
    endMs = getLong(3),
    reelsCount = getInt(4),
    durationMs = getLong(5),
  )

  private fun Cursor.toLog(): ReelsDetectionLog = ReelsDetectionLog(
    id = getLong(0),
    timestampMs = getLong(1),
    eventType = getString(2) ?: "",
    confidence = getDouble(3),
    result = getString(4) ?: "",
  )

  companion object {
    private val DAILY_COLUMNS = arrayOf(
      "date", "total_reels", "instagram_ms", "reels_ms", "session_count", "created_at", "updated_at",
    )
    private val SESSION_COLUMNS = arrayOf("id", "date", "start_ms", "end_ms", "reels_count", "duration_ms")
  }
}
