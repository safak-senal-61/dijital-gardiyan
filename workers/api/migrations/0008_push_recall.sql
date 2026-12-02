-- Push geri çağırma defteri.
-- "Son görülme" yeni sütun gerektirmez: daily_usage.updated_at kullanılır.
-- Worker ilk cron çalışmasında bu tabloyu kendisi de oluşturabilir
-- (CREATE TABLE IF NOT EXISTS), bu dosya şemayı belgelemek içindir.

CREATE TABLE IF NOT EXISTS push_log (
  user_id TEXT PRIMARY KEY,
  last_push_at TEXT NOT NULL
);
