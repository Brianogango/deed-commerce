#!/usr/bin/env bash
# Run the shop as several copies, so it uses more than one of the server's processors.
#
# Why: pages that are made for each visit (search, cart, checkout, account) all went through one
# Node process, which uses one processor. At 500 shoppers a search waited seconds for its turn
# (load test, 30 Dec 2026). Each copy is its own process on its own port; Nginx shares requests
# between them. A price change from the ERP reaches all copies at once (lib/refresh.ts).
#
# Usage, as root on the server, from the shop's folder:
#   bash scripts/shop-processes.sh          three copies (safe to run again)
#   bash scripts/shop-processes.sh 2        two copies (1 to 8)
#   bash scripts/shop-processes.sh --one    back to one copy
#   bash scripts/shop-processes.sh --status say how it is running now
#
# The shop is down for the few seconds its processes take to start; if the Nginx page cache is on
# (scripts/nginx-page-cache.sh), cached pages are still handed out meanwhile. Nginx is checked
# (nginx -t) before it is reloaded; if the check fails the site file is put back. Nothing of the
# ERPs is touched. The usual deploy line (pm2 restart deed-commerce --update-env) restarts every copy.
#
# Settings (rarely needed): NAME=deed-commerce  SITE=/etc/nginx/sites-available/$NAME
set -euo pipefail

NAME="${NAME:-deed-commerce}"
DIR="${DIR:-$(cd "$(dirname "$0")/.." && pwd)}"
NGINX_DIR="${NGINX_DIR:-/etc/nginx}"
SITE="${SITE:-$NGINX_DIR/sites-available/$NAME}"
GROUP_CONF="$NGINX_DIR/conf.d/$NAME-copies.conf"
GROUP="$(printf '%s' "$NAME" | tr -c 'a-zA-Z0-9' '_')_copies"
BACKUPS="${BACKUPS:-/root/nginx-backups}"
NGINX_TEST="${NGINX_TEST:-nginx -t}"
NGINX_RELOAD="${NGINX_RELOAD:-systemctl reload nginx}"

say() { printf '\n== %s\n' "$*"; }
die() { printf '\n!! %s\n' "$*" >&2; exit 1; }

command -v pm2 >/dev/null || die "PM2 is not installed."
[ -f "$SITE" ] || die "No Nginx site file at $SITE. Find the shop's file (grep -l 'proxy_pass' $NGINX_DIR/sites-enabled/*) and run again with SITE=/path/to/it"
[ -f "$DIR/ecosystem.config.cjs" ] || die "$DIR/ecosystem.config.cjs is missing: pull the latest code first (git pull --ff-only)."
[ -d "$DIR/.next" ] || die "The shop has not been built in $DIR (.next is missing). Run the usual deploy line first."

# The port the shop was set up on: the one copy's port, or the first port of the group.
if grep -qE "^[[:space:]]*proxy_pass[[:space:]]+http://$GROUP;" "$SITE"; then
  [ -f "$GROUP_CONF" ] || die "$SITE points at the group $GROUP but $GROUP_CONF is missing. Send Claude both files."
  PORT=$(grep -oE 'server[[:space:]]+127\.0\.0\.1:[0-9]+' "$GROUP_CONF" | head -1 | grep -oE '[0-9]+$')
  NOW_COPIES=$(grep -cE 'server[[:space:]]+127\.0\.0\.1:[0-9]+' "$GROUP_CONF")
else
  PORT=$(grep -oE '^[[:space:]]*proxy_pass[[:space:]]+http://127\.0\.0\.1:[0-9]+;' "$SITE" | head -1 | grep -oE '[0-9]+' | tail -1 || true)
  NOW_COPIES=1
fi
[ -n "${PORT:-}" ] || die "$SITE has no 'proxy_pass http://127.0.0.1:PORT;' line, so this is not the shop's site file as server-setup.sh wrote it. Nothing was changed."

answers() { curl -fsS -o /dev/null --max-time 5 "http://127.0.0.1:$1/api/health" 2>/dev/null || curl -sS -o /dev/null --max-time 5 "http://127.0.0.1:$1/" 2>/dev/null; }

case "${1:-}" in
  --status)
    echo "Nginx sends the shop's requests to $NOW_COPIES cop$([ "$NOW_COPIES" = 1 ] && echo y || echo ies), first port $PORT."
    for i in $(seq 0 $((NOW_COPIES - 1))); do p=$((PORT + i)); if answers "$p"; then echo "  port $p: answering"; else echo "  port $p: NOT answering"; fi; done
    pm2 describe "$NAME" 2>/dev/null | grep -cE '^│ status' | sed 's/^/  PM2 processes named '"$NAME"': /' || true
    exit 0 ;;
  --one) COPIES=1 ;;
  "") COPIES=3 ;;
  *) COPIES="$1" ;;
esac
case "$COPIES" in [1-8]) ;; *) die "Say how many copies, 1 to 8 (or --one, --status). Got: $COPIES" ;; esac

say "1/4 Checks"
echo "Shop folder $DIR, site file $SITE, first port $PORT. Now: $NOW_COPIES. Wanted: $COPIES."
grep -qE "include[[:space:]]+($NGINX_DIR/)?conf\.d/\*\.conf" "$NGINX_DIR/nginx.conf" || die "$NGINX_DIR/nginx.conf does not load conf.d/*.conf, so the group of copies would never be read. Nothing was changed."
# The extra ports must be free (ports the shop itself holds now are fine: its processes are replaced).
MINE=$(pm2 jlist 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).filter(p=>p.name===process.argv[1]).map(p=>p.pm2_env&&p.pm2_env.PORT).filter(Boolean).join(" "))}catch{console.log("")}})' "$NAME" || true)
for i in $(seq 0 $((COPIES - 1))); do
  p=$((PORT + i))
  if (exec 3<>"/dev/tcp/127.0.0.1/$p") 2>/dev/null; then
    case " $MINE $PORT " in *" $p "*) ;; *) die "Port $p is in use by something that is not the shop. Nothing was changed. Tell Claude what uses it: ss -ltnp | grep :$p" ;; esac
  fi
done

mkdir -p "$BACKUPS" "$NGINX_DIR/conf.d"
BACKUP="$BACKUPS/$(basename "$SITE").$(date +%Y%m%d-%H%M%S)"
cp -p "$SITE" "$BACKUP"
HAD_GROUP=0; [ -f "$GROUP_CONF" ] && { HAD_GROUP=1; cp -p "$GROUP_CONF" "$BACKUP.copies"; }

say "2/4 Start $COPIES cop$([ "$COPIES" = 1 ] && echo y || echo ies) of the shop"
pm2 delete "$NAME" >/dev/null 2>&1 || true
( cd "$DIR" && SHOP_NAME="$NAME" SHOP_PORT="$PORT" SHOP_COPIES="$COPIES" pm2 start ecosystem.config.cjs >/dev/null )
for i in $(seq 0 $((COPIES - 1))); do
  p=$((PORT + i)); ok=0
  for _ in $(seq 1 40); do if answers "$p"; then ok=1; break; fi; sleep 1.5; done
  [ "$ok" = 1 ] && echo "  port $p: answering" || die "The copy on port $p did not answer within a minute. Nginx was NOT changed, so the site still goes to port $PORT. Look at: pm2 logs $NAME --lines 40"
done
pm2 save >/dev/null

say "3/4 Nginx"
if [ "$COPIES" = 1 ]; then
  sed -E "s#^([[:space:]]*)proxy_pass[[:space:]]+http://$GROUP;#\1proxy_pass http://127.0.0.1:$PORT;#" "$BACKUP" > "$SITE"
  rm -f "$GROUP_CONF"
else
  {
    echo "# Written by scripts/shop-processes.sh ($NAME). The shop's copies; requests are shared between them in turn."
    echo "# A copy that does not answer is left out for 5 seconds and the request goes to the next one."
    echo "upstream $GROUP {"
    for i in $(seq 0 $((COPIES - 1))); do echo "    server 127.0.0.1:$((PORT + i)) max_fails=1 fail_timeout=5s;"; done
    echo "}"
  } > "$GROUP_CONF"
  sed -E "s#^([[:space:]]*)proxy_pass[[:space:]]+http://(127\.0\.0\.1:$PORT|$GROUP);#\1proxy_pass http://$GROUP;#" "$BACKUP" > "$SITE"
fi
if ! $NGINX_TEST; then
  cp -p "$BACKUP" "$SITE"
  if [ "$HAD_GROUP" = 1 ]; then cp -p "$BACKUP.copies" "$GROUP_CONF"; else rm -f "$GROUP_CONF"; fi
  die "Nginx refused the new settings, so they were taken out again and Nginx was NOT reloaded. The copies are running, and the site still goes to port $PORT. Send Claude the lines above."
fi
$NGINX_RELOAD

say "4/4 Done"
echo "The shop runs as $COPIES cop$([ "$COPIES" = 1 ] && echo y || echo ies) on port$([ "$COPIES" = 1 ] || echo s) $PORT$([ "$COPIES" = 1 ] || echo " to $((PORT + COPIES - 1))"). The site file as it was: $BACKUP"
echo "Deploys are unchanged: pm2 restart $NAME --update-env restarts every copy."
[ "$COPIES" = 1 ] || echo "To go back to one: bash scripts/shop-processes.sh --one"
