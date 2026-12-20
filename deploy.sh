#!/usr/bin/env bash
# Deploy తెలుగు అలర్ట్ to Cloudflare Workers + D1 (free plan).
# Usage: ACC=<account id> [TOKEN_FILE=/path/to/token] ./deploy.sh
set -euo pipefail

API=https://api.cloudflare.com/client/v4
TOKEN_FILE=${TOKEN_FILE:-/home/sandbox/.vault/cloudflare-api-token-instinct-deploy-388d5f/password}
T=$(cat "$TOKEN_FILE")
ACC=${ACC:?set ACC to the Cloudflare account id}
NAME=telugu-alert
DB_NAME=telugu-alert
DIR=$(cd "$(dirname "$0")" && pwd)

auth=(-H "Authorization: Bearer $T")

echo "== D1 database"
DBID=$(curl -s "${auth[@]}" "$API/accounts/$ACC/d1/database" | jq -r --arg n "$DB_NAME" '.result[]?|select(.name==$n)|.uuid' | head -1)
if [ -z "$DBID" ]; then
  DBID=$(curl -s -X POST "${auth[@]}" -H 'content-type: application/json' \
    --data "{\"name\":\"$DB_NAME\"}" "$API/accounts/$ACC/d1/database" | jq -r '.result.uuid')
fi
echo "   db=$DBID"

echo "== schema"
python3 "$DIR/apply_sql.py" "$ACC" "$DBID" "$DIR/schema.sql"

if [ -f "$DIR/seed.sql" ]; then
  echo "== seed"
  python3 "$DIR/apply_sql.py" "$ACC" "$DBID" "$DIR/seed.sql"
fi

echo "== session secret"
SECRET_FILE="$DIR/.session_secret"
if [ ! -f "$SECRET_FILE" ]; then openssl rand -hex 32 > "$SECRET_FILE"; chmod 600 "$SECRET_FILE"; fi
SESSION_SECRET=$(cat "$SECRET_FILE")

KEYS_FILE="$DIR/.keys"
if [ -f "$KEYS_FILE" ]; then
  ADMIN_KEY=$(python3 -c "import json;print(json.load(open('$KEYS_FILE'))['ADMIN_KEY'])")
  INDEXNOW_KEY=$(python3 -c "import json;print(json.load(open('$KEYS_FILE'))['INDEXNOW_KEY'])")
else
  ADMIN_KEY=""; INDEXNOW_KEY=""
fi

META=$(jq -nc --arg db "$DBID" --arg cid "${GOOGLE_CLIENT_ID:-477614136986-t0tuerfti7ftenj21l6e7m6r9bhv7p91.apps.googleusercontent.com}" \
  --arg email "${ALLOWED_EMAIL:-pbalachandra002@gmail.com}" --arg s "$SESSION_SECRET" \
  --arg enabled "${GOOGLE_LOGIN_ENABLED:-false}" --arg tg "${TELEGRAM_CHAT_ID:-}" \
  --arg ak "${ADMIN_KEY:-}" --arg ik "${INDEXNOW_KEY:-}" \
  '{main_module:"worker.js",compatibility_date:"2026-12-01",bindings:[
     {type:"d1",name:"DB",id:$db},
     {type:"plain_text",name:"GOOGLE_CLIENT_ID",text:$cid},
     {type:"plain_text",name:"ALLOWED_EMAIL",text:$email},
     {type:"plain_text",name:"GOOGLE_LOGIN_ENABLED",text:($enabled)},
     {type:"plain_text",name:"TELEGRAM_CHAT_ID",text:($tg)},
     {type:"secret_text",name:"SESSION_SECRET",text:$s},
     (if $ak != "" then {type:"secret_text",name:"ADMIN_KEY",text:$ak} else empty end),
     (if $ik != "" then {type:"plain_text",name:"INDEXNOW_KEY",text:$ik} else empty end)]}')

echo "== upload worker"
curl -s -X PUT "${auth[@]}" \
  -F "metadata=$META;type=application/json" \
  -F "worker.js=@$DIR/worker.js;type=application/javascript+module" \
  "$API/accounts/$ACC/workers/scripts/$NAME" | jq -c '{success, errors}'

echo "== cron (every 6 hours)"
curl -s -X PUT "${auth[@]}" -H 'content-type: application/json' \
  --data '{"crontab":["0 */6 * * *"]}' \
  "$API/accounts/$ACC/workers/scripts/$NAME/schedules" | jq -c '{success, errors, result}'

echo "== health"
sleep 3
curl -s "https://$NAME.pbalachandra002.workers.dev/health" || true
echo

echo "== IndexNow ping"
if [ -n "${INDEXNOW_KEY:-}" ]; then
  URLS=$(curl -s "https://$NAME.pbalachandra002.workers.dev/sitemap.xml" \
    | grep -o '<loc>[^<]*</loc>' | sed 's/<[^>]*>//g' | python3 -c "import sys,json;print(json.dumps([l.strip() for l in sys.stdin if l.strip()]))")
  curl -s -o /dev/null -w "   indexnow:%{http_code}\n" -X POST -H 'content-type: application/json' \
    -d "{\"host\":\"$NAME.pbalachandra002.workers.dev\",\"key\":\"$INDEXNOW_KEY\",\"keyLocation\":\"https://$NAME.pbalachandra002.workers.dev/$INDEXNOW_KEY.txt\",\"urlList\":$URLS}" \
    https://api.indexnow.org/indexnow
else
  echo "   skipped (no INDEXNOW_KEY)"
fi
