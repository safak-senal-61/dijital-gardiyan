-- Dijital Gardiyan API — 0003: uygulama kataloğu önbelleği.
--
-- Katalog sorguları (ad → gerçek ad + logo) Apple iTunes Search API'sinden
-- yapılır. Sonuçlar burada tutulur; böylece aynı uygulama için tekrar tekrar
-- dış istek atılmaz ve kullanıcıların hangi uygulamaları kullandığı dış
-- servise sürekli sorulmaz.

CREATE TABLE IF NOT EXISTS app_catalog_cache (
  cache_key TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  fetched_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_app_catalog_fetched ON app_catalog_cache(fetched_at);
