-- Dijital Gardiyan API — 0002: ayarlar, uygulama bazlı kullanım, limitler,
-- odak oturumları, yarışmalar ve başarımlar.
--
-- Kural: istemci yalnızca ölçtüğü ham veriyi gönderir; puan, XP ve başarım
-- kararı sunucuda verilir.

CREATE TABLE IF NOT EXISTS user_settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  daily_goal_seconds INTEGER NOT NULL DEFAULT 14400,
  language TEXT NOT NULL DEFAULT 'tr',
  theme TEXT NOT NULL DEFAULT 'dark',
  notifications TEXT NOT NULL DEFAULT '{}',
  privacy TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL
);

-- Uygulama bazlı günlük kullanım. Toplam, daily_usage ile ayrı tutulur;
-- burada yalnızca cihazın ölçtüğü süre yazar.
CREATE TABLE IF NOT EXISTS app_usage (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  usage_date TEXT NOT NULL,
  app_identifier TEXT NOT NULL,
  app_display_name TEXT NOT NULL,
  duration_seconds INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, usage_date, app_identifier)
);
CREATE INDEX IF NOT EXISTS idx_app_usage_user_date ON app_usage(user_id, usage_date);

-- Uygulama limitleri. schedule: {"days":[1,2,3],"start":"09:00","end":"18:00"}
CREATE TABLE IF NOT EXISTS app_limits (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  app_identifier TEXT NOT NULL,
  app_display_name TEXT NOT NULL,
  daily_limit_seconds INTEGER NOT NULL,
  schedule TEXT NOT NULL DEFAULT '{}',
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, app_identifier)
);

-- Odak oturumları. Süre sunucuda doğrulanır: geçen gerçek zamandan uzun
-- bildirilen oturum tamamlanmış sayılmaz.
CREATE TABLE IF NOT EXISTS focus_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  planned_seconds INTEGER NOT NULL,
  actual_seconds INTEGER NOT NULL DEFAULT 0,
  started_at TEXT NOT NULL,
  completed_at TEXT,
  status TEXT NOT NULL DEFAULT 'running',
  xp_awarded INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_focus_user_started ON focus_sessions(user_id, started_at);

CREATE TABLE IF NOT EXISTS challenges (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  challenge_type TEXT NOT NULL DEFAULT 'discipline',
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_challenges_dates ON challenges(start_date, end_date);

CREATE TABLE IF NOT EXISTS challenge_participants (
  challenge_id TEXT NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  completed_tasks INTEGER NOT NULL DEFAULT 0,
  joined_at TEXT NOT NULL,
  PRIMARY KEY (challenge_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_challenge_user ON challenge_participants(user_id);

-- Başarım kataloğu kodda (workers/api/src/lib/achievements.ts); burada yalnızca
-- kimin ne zaman açtığı tutulur.
CREATE TABLE IF NOT EXISTS user_achievements (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  unlocked_at TEXT NOT NULL,
  PRIMARY KEY (user_id, code)
);
