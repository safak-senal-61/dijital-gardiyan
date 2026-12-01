-- Cron ile üretilen haftalık özetler. Aynı hafta için tek satır tutulur;
-- yeniden çalıştırma (retry) mükerrer XP üretmez.
CREATE TABLE IF NOT EXISTS weekly_summaries (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week_start TEXT NOT NULL,
  days_tracked INTEGER NOT NULL,
  days_goal_met INTEGER NOT NULL,
  total_seconds INTEGER NOT NULL,
  average_seconds INTEGER NOT NULL,
  goal_seconds INTEGER NOT NULL,
  score REAL NOT NULL,
  improved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, week_start)
);

CREATE INDEX IF NOT EXISTS idx_weekly_summaries_week ON weekly_summaries(week_start);
