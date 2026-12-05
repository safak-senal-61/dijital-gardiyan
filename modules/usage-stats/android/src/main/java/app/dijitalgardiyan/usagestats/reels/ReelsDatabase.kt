package app.dijitalgardiyan.usagestats.reels

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

/**
 * Reels istatistikleri için cihaz içi SQLite veritabanı.
 *
 * Room/KSP eklemek mevcut Expo modülünün derlemesini ve bağımlılık yüzeyini
 * gereksiz büyüteceği için Android'in yerleşik SQLite API'si kullanıldı. Şema
 * küçük, indeksli ve göç edilebilir; hassas içerik (mesaj, ekran metni, video)
 * burada tutulmaz.
 */
class ReelsDatabase private constructor(context: Context) :
  SQLiteOpenHelper(context.applicationContext, NAME, null, VERSION) {

  override fun onCreate(db: SQLiteDatabase) {
    db.execSQL(
      """
      CREATE TABLE $TABLE_DAILY (
        date TEXT PRIMARY KEY NOT NULL,
        total_reels INTEGER NOT NULL DEFAULT 0,
        instagram_ms INTEGER NOT NULL DEFAULT 0,
        reels_ms INTEGER NOT NULL DEFAULT 0,
        session_count INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )
      """.trimIndent(),
    )
    db.execSQL(
      """
      CREATE TABLE $TABLE_SESSIONS (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        date TEXT NOT NULL,
        start_ms INTEGER NOT NULL,
        end_ms INTEGER NOT NULL DEFAULT 0,
        reels_count INTEGER NOT NULL DEFAULT 0,
        duration_ms INTEGER NOT NULL DEFAULT 0
      )
      """.trimIndent(),
    )
    db.execSQL("CREATE INDEX idx_reels_sessions_date ON $TABLE_SESSIONS(date)")
    db.execSQL(
      """
      CREATE TABLE $TABLE_LOG (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        timestamp INTEGER NOT NULL,
        event_type TEXT NOT NULL,
        confidence REAL NOT NULL DEFAULT 0,
        result TEXT NOT NULL
      )
      """.trimIndent(),
    )
    db.execSQL("CREATE INDEX idx_reels_log_time ON $TABLE_LOG(timestamp)")
  }

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
    // İstatistikler kullanıcı verisidir; ileride göç gerekirse burada ALTER TABLE
    // ile eklenir. Şimdilik yalnızca ilk şema var.
  }

  companion object {
    private const val NAME = "dijital_gardiyan_reels.db"
    private const val VERSION = 1
    const val TABLE_DAILY = "reels_daily_stats"
    const val TABLE_SESSIONS = "reels_sessions"
    const val TABLE_LOG = "reels_detection_log"

    @Volatile
    private var instance: ReelsDatabase? = null

    fun get(context: Context): ReelsDatabase =
      instance ?: synchronized(this) {
        instance ?: ReelsDatabase(context.applicationContext).also { instance = it }
      }
  }
}
