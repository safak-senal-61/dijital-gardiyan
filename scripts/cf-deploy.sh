#!/usr/bin/env bash
# Cloudflare dağıtımı: D1 veritabanı + şema + Worker + AUTH_SECRET.
#
# İki kullanım biçimi vardır:
#   1) Token doğrudan ortamda:   CLOUDFLARE_API_TOKEN=... ./scripts/cf-deploy.sh <ACCOUNT_ID>
#   2) Kayıtlı kimlik üzerinden: CF_WRAP="pplx credentials run custom-cred:api.cloudflare.com --" ./scripts/cf-deploy.sh <ACCOUNT_ID>
#
# Gerekli token izinleri: Account → Workers Scripts:Edit, D1:Edit, Account Settings:Read.

set -euo pipefail

ACCOUNT_ID="${1:-${CLOUDFLARE_ACCOUNT_ID:-}}"
WORKER_NAME="dijital-gardiyan-api"
DB_NAME="dijital-gardiyan"
API="https://api.cloudflare.com/client/v4"
BUILD_DIR="${BUILD_DIR:-/tmp/cfbuild}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if [[ -z "$ACCOUNT_ID" ]]; then
  echo "Kullanım: $0 <ACCOUNT_ID>" >&2
  exit 1
fi

cf() {
  local method="$1"; shift
  local path="$1"; shift
  if [[ -n "${CF_WRAP:-}" ]]; then
    $CF_WRAP curl -sS -X "$method" "$API$path" -H "content-type: application/json" "$@"
  else
    curl -sS -X "$method" "$API$path" -H "authorization: Bearer ${CLOUDFLARE_API_TOKEN:?token yok}" -H "content-type: application/json" "$@"
  fi
}

json() { python3 -c "import sys,json;d=json.load(sys.stdin);print($1)"; }

echo "1/6 Token doğrulanıyor…"
cf GET "/user/tokens/verify" | json "d['result']['status'] if d.get('success') else 'HATA: '+str(d.get('errors'))"

echo "2/6 D1 veritabanı aranıyor…"
DB_JSON=$(cf GET "/accounts/$ACCOUNT_ID/d1/database")
DB_ID=$(echo "$DB_JSON" | python3 -c "
import sys,json
d=json.load(sys.stdin)
items=d.get('result') or []
print(next((i['uuid'] for i in items if i['name']=='$DB_NAME'), ''))
")

if [[ -z "$DB_ID" ]]; then
  echo "    oluşturuluyor…"
  DB_ID=$(cf POST "/accounts/$ACCOUNT_ID/d1/database" --data "{\"name\":\"$DB_NAME\"}" | json "d['result']['uuid']")
fi
echo "    D1 id: $DB_ID"

echo "3/6 Şema uygulanıyor…"
# Tüm migration dosyaları sırayla uygulanır; hepsi idempotenttir.
for migration in "$ROOT"/workers/api/migrations/*.sql; do
  echo "    $(basename "$migration")"
  python3 - "$migration" > /tmp/cf-statements.txt <<'PY'
import sys, re
sql = open(sys.argv[1]).read()
sql = re.sub(r'--[^\n]*', '', sql)
for stmt in [s.strip() for s in sql.split(';')]:
    if stmt:
        print(stmt.replace('\n', ' '))
PY
  while IFS= read -r stmt; do
    printf '      → %s…\n' "$(echo "$stmt" | cut -c1-60)"
    cf POST "/accounts/$ACCOUNT_ID/d1/database/$DB_ID/query" \
      --data "$(python3 -c 'import json,sys;print(json.dumps({"sql":sys.argv[1]}))' "$stmt")" \
      | json "'tamam' if d.get('success') else 'HATA: '+str(d.get('errors'))"
  done < /tmp/cf-statements.txt
done

echo "4/6 Worker paketleniyor…"
mkdir -p "$BUILD_DIR"
sed "s/BURAYA_D1_DATABASE_ID/$DB_ID/" "$ROOT/workers/api/wrangler.toml" > /tmp/wrangler.deploy.toml
npx --prefix "$ROOT" wrangler deploy --dry-run --outdir "$BUILD_DIR" --config /tmp/wrangler.deploy.toml >/dev/null
echo "    $(wc -c < "$BUILD_DIR/index.js") bayt"

echo "5/6 Worker yükleniyor…"
if [[ -n "${CF_WRAP:-}" ]]; then
  $CF_WRAP curl -sS -X PUT "$API/accounts/$ACCOUNT_ID/workers/scripts/$WORKER_NAME" \
    -F "metadata={\"main_module\":\"index.js\",\"compatibility_date\":\"2026-11-30\",\"bindings\":[{\"type\":\"d1\",\"name\":\"DB\",\"id\":\"$DB_ID\"},{\"type\":\"plain_text\",\"name\":\"ALLOWED_ORIGINS\",\"text\":\"*\"},{\"type\":\"plain_text\",\"name\":\"PBKDF2_ITERATIONS\",\"text\":\"100000\"},{\"type\":\"plain_text\",\"name\":\"TOKEN_TTL_DAYS\",\"text\":\"30\"}]};type=application/json" \
    -F "index.js=@$BUILD_DIR/index.js;type=application/javascript"
else
  ( cd "$ROOT" && npx wrangler deploy --config /tmp/wrangler.deploy.toml )
fi

echo "6/6 AUTH_SECRET ayarlanıyor…"
if [[ -z "${AUTH_SECRET:-}" ]]; then
  AUTH_SECRET=$(openssl rand -hex 32)
  echo "    yeni anahtar üretildi (32 bayt)"
fi
cf PUT "/accounts/$ACCOUNT_ID/workers/scripts/$WORKER_NAME/secrets" \
  --data "$(python3 -c 'import json,os;print(json.dumps({"name":"AUTH_SECRET","text":os.environ["AUTH_SECRET"],"type":"secret_text"}))')" \
  | json "'tamam' if d.get('success') else 'HATA: '+str(d.get('errors'))"

echo
echo "Bitti. Adres: https://$WORKER_NAME.<hesap-alt-alan>.workers.dev"
echo "İstemci için: EXPO_PUBLIC_API_URL=https://$WORKER_NAME.<hesap-alt-alan>.workers.dev"
echo "Sağlık kontrolü: curl https://$WORKER_NAME.<hesap-alt-alan>.workers.dev/healthz"
