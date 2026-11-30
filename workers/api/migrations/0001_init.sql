-- Dijital Gardiyan API — D1 şeması
-- Tüm zamanlar ISO-8601 UTC metni olarak tutulur (D1/SQLite tarih tipi yok).

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  iterations INTEGER NOT NULL,
  token_version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  display_name TEXT,
  avatar_url TEXT,
  daily_goal_seconds INTEGER NOT NULL DEFAULT 14400,
  share_usage_with_friends INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

-- Günlük toplam kullanım. İstemci yalnızca cihazda ölçtüğü saniyeyi gönderir;
-- sunucu üst sınırı ve tarih aralığını doğrular.
CREATE TABLE IF NOT EXISTS daily_usage (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  usage_date TEXT NOT NULL,
  total_seconds INTEGER NOT NULL,
  goal_seconds INTEGER NOT NULL,
  source TEXT NOT NULL DEFAULT 'device',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, usage_date)
);
CREATE INDEX IF NOT EXISTS idx_usage_date ON daily_usage(usage_date);

-- XP defteri. amount istemciden gelmez; sunucu kendi kurallarıyla yazar.
CREATE TABLE IF NOT EXISTS xp_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  amount INTEGER NOT NULL,
  ref TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, kind, ref)
);
CREATE INDEX IF NOT EXISTS idx_xp_user ON xp_ledger(user_id);

CREATE TABLE IF NOT EXISTS friendships (
  requester_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  PRIMARY KEY (requester_id, receiver_id)
);
CREATE INDEX IF NOT EXISTS idx_friends_receiver ON friendships(receiver_id, status);

CREATE TABLE IF NOT EXISTS subscriptions (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entitlement TEXT NOT NULL,
  expires_at TEXT,
  source TEXT NOT NULL DEFAULT 'none',
  active INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, entitlement)
);
