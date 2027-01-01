#!/usr/bin/env bash
# Move the shop from the test ERP to the live ERP.
#
# Usage, as root on the server, from the shop's folder:
#   bash scripts/use-live-erp.sh                 check only, changes nothing
#   bash scripts/use-live-erp.sh --go            switch to the live ERP
#   bash scripts/use-live-erp.sh --payments-on   open the cart and checkout (needs live Pesapal or M-Pesa keys on the live ERP)
#   bash scripts/use-live-erp.sh --back          return to the settings, database and build from before the last change
#
# What --go does:
#   - asks for the live ERP's store key and webhook secret (typed or pasted hidden; never shown or logged)
#   - gives the shop a new, empty database, because the accounts and orders in the present one point at
#     customers and orders of the test ERP. The present database is kept as it is.
#   - builds the shop on the live ERP's catalogue and restarts it. If anything fails, everything is put back.
#   - with live Pesapal keys only, customers sign in and pay on Pesapal's page (cards and M-Pesa).
#   - without any live payment keys the shop opens as a catalogue: customers order on WhatsApp.
#     No cart, no online payment, until --payments-on.
# Neither ERP is changed.
set -Eeuo pipefail
trap '' HUP

DIR="${DIR:-$(cd "$(dirname "$0")/.." && pwd)}"
NAME="${NAME:-deed-commerce}"
ENV_FILE="$DIR/.env"
LIVE="${LIVE:-https://erp.deed.co.ke}"
TEST_HOST="${TEST_HOST:-test-erp.deed.co.ke}"
ERP_ENV="${ERP_ENV:-/var/www/deed-erp/.env}"
KEEP="${KEEP:-/root/shop-before-live}"
PSQL_ADMIN="${PSQL_ADMIN:-sudo -u postgres psql}"

say() { printf '\n== %s\n' "$*"; }
die() { printf '\n!! %s\n' "$*" >&2; exit 1; }

[ -f "$ENV_FILE" ] || die "No settings file at $ENV_FILE. Run this from the shop's folder."
cd "$DIR"
command -v pm2 >/dev/null || die "PM2 is not installed."

# One value from an env file, read as text (the file is never executed here).
value() { sed -nE "s/^[[:space:]]*(export[[:space:]]+)?$2=//p" "$1" 2>/dev/null | tail -1 | sed -E "s/^\"(.*)\"\$/\1/; s/^'(.*)'\$/\1/; s/[[:space:]]+\$//"; }
# Change settings in .env: NAME=value lines on standard input, so secrets are in no process list.
set_values() {
  node -e '
    const fs = require("fs"), file = process.argv[1];
    const next = new Map(fs.readFileSync(0, "utf8").split("\n").filter(Boolean).map(l => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
    const seen = new Set();
    const out = fs.readFileSync(file, "utf8").replace(/\n+$/, "").split("\n").flatMap(line => {
      const k = (line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)=/) || [])[1];
      if (!k || !next.has(k)) return [line];
      if (seen.has(k)) return [];
      seen.add(k);
      return [`${k}=${next.get(k)}`];
    });
    for (const [k, v] of next) if (!seen.has(k)) out.push(`${k}=${v}`);
    fs.writeFileSync(file, out.join("\n") + "\n", { mode: 0o600 });
  ' "$ENV_FILE"
}
# GET an address of the live ERP with the store key; the key goes in on standard input. Prints the status code.
ask_live() { printf 'header = "Authorization: Bearer %s"\n' "$1" | curl -sS -K - -o "$2" -w '%{http_code}' --max-time 40 "$LIVE/api/public/v1/commerce/$3" || true; }

port() { local p; p=$(pm2 jlist 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const p=JSON.parse(s).find(p=>p.name===process.argv[1]);console.log((p&&p.pm2_env&&p.pm2_env.PORT)||"")}catch{console.log("")}})' "$NAME" || true); echo "${p:-$(value "$ENV_FILE" PORT)}"; }
restart() { pm2 restart "$NAME" --update-env >/dev/null; }
# The shop answers its home page, and its security header names this ERP as the place its pictures come from.
shop_uses() {
  local host="$1" p i; p=$(port); p="${p:-3100}"
  for i in $(seq 1 40); do
    if curl -fsS -o /dev/null -D "$TMP/head" --max-time 20 "http://127.0.0.1:$p/" 2>/dev/null && grep -qiE "img-src[^;]*https://$host([ ;]|\$)" "$TMP/head"; then return 0; fi
    sleep 2
  done
  return 1
}
clear_page_cache() { local c="/var/cache/nginx/$NAME"; [ ! -d "$c" ] || find "$c" -type f -delete 2>/dev/null || true; }
# The page cache in Nginx, where it is on, gets this version's settings (how long a page may be kept). If that
# fails the cache keeps its earlier settings (the script puts them back) and the shop is not affected.
renew_page_cache() {
  local site="/etc/nginx/sites-available/$NAME"
  [ "$(id -u)" = 0 ] && [ -f "$site" ] || return 0
  bash "$DIR/scripts/nginx-page-cache.sh" --status 2>/dev/null | grep -q "is ON" || return 0
  if bash "$DIR/scripts/nginx-page-cache.sh" >/tmp/deed-page-cache.log 2>&1; then echo "Page cache settings renewed."; else echo "Note: the page cache kept its earlier settings. Send Claude: cat /tmp/deed-page-cache.log"; fi
}
mpesa_live() { [ "$(value "$ERP_ENV" MPESA_ENV)" = production ] && [ -n "$(value "$ERP_ENV" MPESA_SHORTCODE)" ] && [ "$(value "$ERP_ENV" MPESA_SHORTCODE)" != 174379 ] && [ -n "$(value "$ERP_ENV" MPESA_PASSKEY)" ] && [ -n "$(value "$ERP_ENV" MPESA_CONSUMER_KEY)" ] && [ -n "$(value "$ERP_ENV" MPESA_CONSUMER_SECRET)" ]; }
card_live() { [ "$(value "$ERP_ENV" PESAPAL_ENV)" = live ] && [ -n "$(value "$ERP_ENV" PESAPAL_CONSUMER_KEY)" ] && [ -n "$(value "$ERP_ENV" PESAPAL_CONSUMER_SECRET)" ]; }

# What the shop offers, from the live keys the live ERP has.
payment_settings() {
  case "$M$C" in
    1*) echo "STORE_PHASE=3"; echo "MPESA_PROMPTS=on" ;;
    01) echo "STORE_PHASE=3"; echo "MPESA_PROMPTS=off" ;;
    *) echo "STORE_PHASE=1"; echo "MPESA_PROMPTS=off" ;;
  esac
  if [ "$C" = 1 ]; then echo "CARD_PROVIDER_HOSTS=pay.pesapal.com"; else echo "CARD_PROVIDER_HOSTS="; fi
}

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
NOW="$(value "$ENV_FILE" ERP_BASE_URL)"; NOW="${NOW%/}"

# --- Keep a way back: settings and build. The database is never touched, only which one is used.
keep() {
  rm -rf "$KEEP.new"; mkdir -p "$KEEP.new"; chmod 700 "$KEEP.new"
  cp -p "$ENV_FILE" "$KEEP.new/env"
  [ ! -d .next ] || cp -a .next "$KEEP.new/next"
}
restore_from() {
  cp -p "$1/env" "$ENV_FILE"
  if [ -d "$1/next" ]; then rm -rf .next.failed; [ ! -d .next ] || mv .next .next.failed; cp -a "$1/next" .next; rm -rf .next.failed; fi
  restart; clear_page_cache
}
CHANGING=0
undo() {
  local code=$?
  # A step inside ( ) or $( ) only reports; the main script does the undoing, once.
  [ "$BASHPID" = "$$" ] || exit "$code"
  trap - ERR INT TERM
  if [ "$CHANGING" = 1 ]; then
    echo; echo "!! Something failed. Putting the shop back as it was."
    if restore_from "$KEEP.new"; then echo "The shop runs with its earlier settings again. Send Claude the lines above."; else echo "PUTTING BACK FAILED. The earlier settings and build are in $KEEP.new. Send Claude the lines above."; fi
  fi
  exit "$([ "$code" = 0 ] && echo 1 || echo "$code")"
}
trap undo ERR INT TERM

build() {
  local mb=3072 free
  free=$(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo 2>/dev/null || echo 99999)
  [ "$free" -ge 4096 ] || { echo "Only ${free} MB of memory is free and the build needs about 4096. Try at a quieter time."; false; }
  rm -rf .next/cache/fetch-cache   # answers of the other ERP
  NODE_OPTIONS=--max-old-space-size=$mb nice -n 10 npm run build
}

case "${1:-}" in
  "" | --check) MODE=check ;;
  --go) MODE=go ;;
  --payments-on) MODE=payments ;;
  --back) MODE=back ;;
  *) die "Usage: use-live-erp.sh [--go | --payments-on | --back]" ;;
esac

if [ "$MODE" = back ]; then
  [ -f "$KEEP/env" ] || die "Nothing to go back to: $KEEP holds no earlier settings."
  OLD="$(value "$KEEP/env" ERP_BASE_URL)"
  echo "This returns the shop to $OLD with the settings, database and build from before the last change."
  read -r -p "Type GO BACK to continue: " a; [ "$a" = "GO BACK" ] || die "Nothing was changed."
  trap - ERR
  restore_from "$KEEP"
  h="${OLD#https://}"; shop_uses "${h%%/*}" && echo "==== DONE: the shop uses $OLD again." || die "The shop did not answer as expected. Look at: pm2 logs $NAME --lines 40"
  exit 0
fi

say "Where the shop is now"
echo "ERP:        ${NOW:-none (sample catalogue)}"
echo "Address:    $(value "$ENV_FILE" SITE_URL)"
if mpesa_live; then M=1; echo "M-Pesa:     live keys on the live ERP"; else M=0; echo "M-Pesa:     no live keys on the live ERP ($([ "$(value "$ERP_ENV" MPESA_SHORTCODE)" = 174379 ] && echo "it has Safaricom's test shortcode 174379" || echo "MPESA_ENV is not production, or a key is missing"))"; fi
if card_live; then C=1; echo "Card:       live Pesapal keys on the live ERP"; else C=0; echo "Card:       no live Pesapal keys on the live ERP"; fi

if [ "$MODE" = payments ]; then
  [ "$NOW" = "$LIVE" ] || die "The shop is not on the live ERP yet. Run --go first."
  [ "$M$C" != 00 ] || die "Online orders need live payment keys on the live ERP first: Pesapal (scripts/deploy/live-pesapal-keys.sh in the ERP) or Safaricom. Nothing was changed."
  [ "$M" = 1 ] || echo "Customers will sign in and pay on Pesapal's page."
  read -r -p "Customers will be able to order and pay online. Type PAYMENTS ON to continue: " a; [ "$a" = "PAYMENTS ON" ] || die "Nothing was changed."
  keep; CHANGING=1
  payment_settings | set_values
  say "Build (a few minutes)"; build
  restart; shop_uses "${LIVE#https://}"; renew_page_cache; clear_page_cache
  CHANGING=0; rm -rf "$KEEP"; mv "$KEEP.new" "$KEEP"
  echo; echo "==== DONE: the cart and checkout are open. Place one small real order to try it."
  exit 0
fi

say "Checks"
[ "$NOW" != "$LIVE" ] || die "The shop already uses the live ERP."
[ -z "$(git status --porcelain --untracked-files=no 2>/dev/null | grep -vE ' (next-env.d.ts|tsconfig.json|tsconfig.tsbuildinfo)$' || true)" ] || die "Files in $DIR were changed by hand. Send Claude the output of: git status --short"
code=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 "$LIVE/api/public/v1/commerce/menu" || true)
[ "$code" = 401 ] || die "The live ERP should refuse a visit without a key (401) but answered ${code:-nothing}."
echo "The live ERP answers and asks for a key. OK."
# An online order must never be marked paid by Safaricom's test system: the live ERP refuses test keys since this version.
[ "$M" = 1 ] || grep -q testKeysOnLiveErp "${ERP_ENV%/.env}/lib/mpesa/config.ts" 2>/dev/null || die "Update the live ERP first: its present version would accept test M-Pesa payments for shop orders. Nothing was changed."
OLD_DB_URL="$(value "$ENV_FILE" DATABASE_URL)"
[ -n "$OLD_DB_URL" ] || die "DATABASE_URL is not set in $ENV_FILE."
db_part() { printf '%s' "$OLD_DB_URL" | node -e 'const u=new URL(require("fs").readFileSync(0,"utf8").trim());console.log(process.argv[1]==="db"?decodeURIComponent(u.pathname.slice(1)):decodeURIComponent(u.username))' "$1"; }
OLD_DB=$(db_part db); DB_USER=$(db_part user)
NEW_DB="${NEW_DB:-${OLD_DB}_live}"
[[ "$OLD_DB" =~ ^[a-z0-9_]+$ && "$DB_USER" =~ ^[a-z0-9_]+$ && "$NEW_DB" =~ ^[a-z0-9_]+$ ]] || die "Unexpected database name in DATABASE_URL. Tell Claude."
count() { $PSQL_ADMIN -d "$OLD_DB" -tAc "SELECT count(*) FROM \"$1\"" 2>/dev/null || echo "?"; }
echo "Present database $OLD_DB: $(count Customer) shop accounts, $(count Order) orders, $(count Organisation) business accounts. It is kept, but the shop stops using it."
if $PSQL_ADMIN -tAc "SELECT 1 FROM pg_database WHERE datname='$NEW_DB'" | grep -q 1; then echo "The new database $NEW_DB exists already and is used again."; else echo "A new empty database $NEW_DB will be made: customers sign up again."; fi
[ "$M$C" != 00 ] && echo "The shop will open with cart and checkout." || echo "The shop will open as a catalogue with WhatsApp ordering: no cart and no online payment yet."

if [ "$MODE" = check ]; then echo; echo "Nothing was changed. To switch: bash scripts/use-live-erp.sh --go"; exit 0; fi

say "The live ERP's store key and webhook secret"
echo "Nothing shows while you paste. Press Enter after each."
read -r -s -p "Store key (Settings > Partner API): " KEY; echo
KEY="$(printf '%s' "$KEY" | tr -d '[:space:]')"
[[ "$KEY" =~ ^[A-Za-z0-9_.-]{16,200}$ ]] || die "That does not look like a key. Nothing was changed."
code=$(ask_live "$KEY" "$TMP/menu" menu)
case "$code" in
  200) echo "The live ERP accepts the key." ;;
  401) die "The live ERP does not know this key (is it the test ERP's?). Nothing was changed." ;;
  403) die "The key works but Online store is not ticked for it. Tick it and run this again. Nothing was changed." ;;
  *) die "The live ERP answered ${code:-nothing}. Nothing was changed." ;;
esac
read -r -s -p "Webhook secret (starts with whsec_): " SECRET; echo
SECRET="$(printf '%s' "$SECRET" | tr -d '[:space:]')"
[[ "$SECRET" =~ ^whsec_[A-Za-z0-9]{32,}$ ]] || die "The secret starts with whsec_. Nothing was changed."
[ "$SECRET" != "$(value "$ENV_FILE" ERP_WEBHOOK_SECRET)" ] || echo "Note: this secret is already in the shop's settings. Fine if you put it there yourself; if it is the test ERP's, the test update will say so afterwards."
if [ "$(ask_live "$KEY" "$TMP/rates" delivery-rates)" = 200 ]; then echo "Delivery areas are set on the live ERP."; else echo "Note: no delivery areas are switched on in the live ERP yet (E-commerce > Settings > Delivery rates)."; fi
# The live shop refuses to start without a real phone and WhatsApp number: say so now, not after the build.
[ "$(ask_live "$KEY" "$TMP/profile" store-profile)" = 200 ] || echo '{}' > "$TMP/profile"
missing=$(PHONE="$(value "$ENV_FILE" STORE_PHONE_DISPLAY)" WA="$(value "$ENV_FILE" STORE_WHATSAPP)" node -e '
  const j = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")), p = j.contact || j;
  const real = v => { const d = String(v || "").replace(/\D/g, ""); return d.length >= 9 && !/^(254)?0?7?0{8}$/.test(d); };
  console.log([real(p.phoneDisplay || p.phone || process.env.PHONE) ? "" : "phone", real(p.whatsapp || process.env.WA) ? "" : "WhatsApp"].filter(Boolean).join(" and "));' "$TMP/profile")
[ -z "$missing" ] || die "The live ERP has no $missing number for the shop. Fill it in under E-commerce > Settings > Contact details, save, and run this again. Nothing was changed."

echo
read -r -p "Type USE LIVE to switch the shop to the live ERP: " a; [ "$a" = "USE LIVE" ] || die "Nothing was changed."

say "1/4 Keep the present settings and build"
keep; CHANGING=1
echo "Kept in $KEEP.new"

say "2/4 Database $NEW_DB"
$PSQL_ADMIN -tAc "SELECT 1 FROM pg_database WHERE datname='$NEW_DB'" | grep -q 1 || $PSQL_ADMIN -q -c "CREATE DATABASE $NEW_DB OWNER $DB_USER"
NEW_DB_URL=$(printf '%s' "$OLD_DB_URL" | node -e 'const u=new URL(require("fs").readFileSync(0,"utf8").trim());u.pathname="/"+process.argv[1];process.stdout.write(u.toString())' "$NEW_DB")
# Any other setting that still names the test ERP (portal, pictures) moves with it.
sed -i "s#https://$TEST_HOST#$LIVE#g" "$ENV_FILE"
{
  echo "SITE_ENV=production"
  echo "ERP_BASE_URL=$LIVE"
  echo "ERP_API_KEY=$KEY"
  echo "ERP_WEBHOOK_SECRET=$SECRET"
  echo "DATABASE_URL=\"$NEW_DB_URL\""
  payment_settings
} | set_values
DATABASE_URL="$NEW_DB_URL" npx prisma migrate deploy
unset KEY SECRET NEW_DB_URL OLD_DB_URL

say "3/4 Build on the live catalogue (a few minutes)"
build

say "4/4 Restart"
restart
shop_uses "${LIVE#https://}"
clear_page_cache
CHANGING=0
rm -rf "$KEEP"; mv "$KEEP.new" "$KEEP"
echo
echo "==== DONE: the shop sells from the live ERP."
echo "Now, on the live ERP: E-commerce > Settings > Store connection > Send a test update."
echo "To return to the test ERP: bash scripts/use-live-erp.sh --back"
