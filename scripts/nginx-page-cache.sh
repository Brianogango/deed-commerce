#!/usr/bin/env bash
# A page cache in Nginx, in front of the shop.
#
# Why: the shop's catalogue pages are the same for every visitor and the shop already keeps
# them ready (app/[lang]/layout.tsx), but handing each copy out still went through the one
# Node process: about 60 requests a second on this server (load test, 29 Dec 2026). With this
# on, Nginx keeps each of those pages for 10 seconds and hands it out itself, so a busy
# moment reaches the shop's process as a few requests a second instead of hundreds.
#
# What is kept, and what never is:
#   - Only answers the shop itself marks as the same for everyone (Cache-Control with
#     s-maxage or public): home, product, plain department, deals, guides, help, scripts,
#     styles, pictures. Plus the two the shop marks for this cache alone (X-Accel-Expires):
#     a department with filters, and the header's "who is signed in" call for a visitor
#     who carries no cookie at all (so: not signed in, empty cart).
#   - Never an answer marked private / no-store (cart, checkout, account, search, sign-in
#     and every other per-visitor page), never one that sets a cookie, never an /api answer
#     to a request that carries a cookie, never an answer that depends on a request header
#     this cache does not look at, and never the router's in-app navigation requests.
#   - English and Kiswahili are kept apart (the deed_lang cookie is part of the key).
#   - A price or stock change shows at most 10 seconds later than without it (an expired page is never handed out).
#
# Usage, as root on the server:
#   bash scripts/nginx-page-cache.sh           switch it on  (safe to run again)
#   bash scripts/nginx-page-cache.sh --off     switch it off again
#   bash scripts/nginx-page-cache.sh --status  say whether it is on
# Nginx is checked (nginx -t) before it is reloaded; if the check fails, everything this
# script changed is put back and Nginx keeps running as it was. Nothing of the ERPs is touched.
#
# Settings (rarely needed): NAME=deed-commerce  SITE=/etc/nginx/sites-available/$NAME
set -euo pipefail

NAME="${NAME:-deed-commerce}"
NGINX_DIR="${NGINX_DIR:-/etc/nginx}"
SITE="${SITE:-$NGINX_DIR/sites-available/$NAME}"
CACHE_DIR="${CACHE_DIR:-/var/cache/nginx/$NAME}"
HTTP_CONF="$NGINX_DIR/conf.d/$NAME-page-cache.conf"
SNIPPET="$NGINX_DIR/snippets/$NAME-page-cache.conf"
BACKUPS="${BACKUPS:-/root/nginx-backups}"
NGINX_TEST="${NGINX_TEST:-nginx -t}"
NGINX_RELOAD="${NGINX_RELOAD:-systemctl reload nginx}"
INCLUDE_LINE="include snippets/$NAME-page-cache.conf;"
ZONE="$(printf '%s' "$NAME" | tr -c 'a-zA-Z0-9' '_')_pages"

say() { printf '\n== %s\n' "$*"; }
die() { printf '\n!! %s\n' "$*" >&2; exit 1; }

[ -f "$SITE" ] || die "No Nginx site file at $SITE. Find the shop's file (grep -l 'proxy_pass' $NGINX_DIR/sites-enabled/*) and run again with SITE=/path/to/it"
is_on() { grep -qF "$INCLUDE_LINE" "$SITE"; }

case "${1:-}" in
  --status)
    if is_on; then echo "The page cache is ON for $SITE (cache in $CACHE_DIR)."; else echo "The page cache is OFF for $SITE."; fi
    exit 0 ;;
esac

mkdir -p "$BACKUPS"
BACKUP="$BACKUPS/$(basename "$SITE").$(date +%Y%m%d-%H%M%S)"
cp -p "$SITE" "$BACKUP"
HAD_HTTP_CONF=0; [ -f "$HTTP_CONF" ] && { HAD_HTTP_CONF=1; cp -p "$HTTP_CONF" "$BACKUP.http"; }
HAD_SNIPPET=0; [ -f "$SNIPPET" ] && { HAD_SNIPPET=1; cp -p "$SNIPPET" "$BACKUP.snippet"; }

# Put back exactly what was there before this run.
restore() {
  cp -p "$BACKUP" "$SITE"
  if [ "$HAD_HTTP_CONF" = 1 ]; then cp -p "$BACKUP.http" "$HTTP_CONF"; else rm -f "$HTTP_CONF"; fi
  if [ "$HAD_SNIPPET" = 1 ]; then cp -p "$BACKUP.snippet" "$SNIPPET"; else rm -f "$SNIPPET"; fi
}
check_and_reload() {
  if ! $NGINX_TEST; then
    restore
    die "Nginx refused the new settings, so they were taken out again and Nginx was NOT reloaded: the shop runs as before. Send Claude the lines above."
  fi
  $NGINX_RELOAD
}

if [ "${1:-}" = "--off" ]; then
  say "Switching the page cache off"
  # The include line goes; the two files go with it.
  grep -vF "$INCLUDE_LINE" "$BACKUP" > "$SITE" || true
  rm -f "$HTTP_CONF" "$SNIPPET"
  check_and_reload
  rm -rf "$CACHE_DIR"
  echo "Off. Every request goes to the shop again. (The site file as it was: $BACKUP)"
  exit 0
fi

say "1/4 Checks"
grep -qE "include[[:space:]]+($NGINX_DIR/)?conf\.d/\*\.conf" "$NGINX_DIR/nginx.conf" || die "$NGINX_DIR/nginx.conf does not load conf.d/*.conf, so the cache settings would never be read. Nothing was changed."
# One copy of the shop (http://127.0.0.1:PORT) or several behind a named group (scripts/shop-processes.sh).
PASSES=$(grep -cE '^[[:space:]]*proxy_pass[[:space:]]+http://(127\.0\.0\.1:[0-9]+|[A-Za-z0-9_]+);' "$SITE" || true)
[ "$PASSES" -ge 1 ] || die "$SITE has no 'proxy_pass http://127.0.0.1:PORT;' line, so this is not the shop's site file as server-setup.sh wrote it. Nothing was changed."
# add_header in a location replaces the ones set above it; only add ours where there are none to lose.
SHOW_STATUS=1; grep -qE '^[[:space:]]*add_header[[:space:]]' "$SITE" && SHOW_STATUS=0
WORKER_USER=$(awk '$1 == "user" { gsub(";", "", $2); print $2; exit }' "$NGINX_DIR/nginx.conf"); WORKER_USER="${WORKER_USER:-www-data}"
echo "Site file $SITE, $PASSES place(s) where requests go to the shop, Nginx runs as $WORKER_USER."

say "2/4 Cache settings"
mkdir -p "$NGINX_DIR/snippets" "$CACHE_DIR"
chown "$WORKER_USER" "$CACHE_DIR" 2>/dev/null || true
cat > "$HTTP_CONF" <<EOF
# Written by scripts/nginx-page-cache.sh (deed-commerce). Remove with: bash scripts/nginx-page-cache.sh --off
# Where the kept pages live: at most 1 GB, forgotten 10 minutes after their last use.
proxy_cache_path $CACHE_DIR levels=1:2 keys_zone=$ZONE:20m max_size=1g inactive=10m use_temp_path=off;

# Kept only when the shop says the answer is the same for everyone: Cache-Control with s-maxage or public
# and nothing private, or the shop's own note to this cache (X-Accel-Expires: seconds), which it puts on
# the few per-visit answers that are still the same for everyone. No such header at all: not kept.
map "\$upstream_http_x_accel_expires|\$upstream_http_cache_control" \$${ZONE}_private {
    default                                  1;
    "~^[1-9][0-9]*\\|"                        0;
    "~*\\|.*(private|no-store|no-cache)"      1;
    "~*\\|.*(s-maxage|public)"                0;
}
# Not kept when the answer depends on a request header this cache does not look at
# (anything by Cookie, User-Agent or Accept-Language; "*" = everything).
# Pictures (/_next/image) differ by the browser's Accept only, and their key has what Accept says.
map "\$uri|\$upstream_http_vary" \$${ZONE}_varies {
    default                                                                0;
    "~*^/_next/image\\|[[:space:]]*accept[[:space:]]*\$"                     0;
    "~*\\|(.*[,[:space:]])?(accept(?!-encoding)|cookie|user-agent|\\*)"      1;
}
# The shop's language is the deed_lang cookie: two copies of a page at most, whatever else is in the cookie.
map \$cookie_deed_lang \$${ZONE}_lang { default en; sw sw; }
# Compressed or not: the shop is asked for exactly one of the two, and each is kept apart.
map \$http_accept_encoding \$${ZONE}_enc { default ""; "~*gzip" gzip; }
# Pictures: the shop picks AVIF or WebP by whether the browser's Accept names them. Four copies at most.
map \$http_accept \$${ZONE}_avif { default ""; "~image/avif" a; }
map \$http_accept \$${ZONE}_webp { default ""; "~image/webp" w; }
map \$uri \$${ZONE}_pic { default ""; /_next/image "\$${ZONE}_avif\$${ZONE}_webp"; }
# /api/…: a request that carries any cookie always goes to the shop and its answer is never kept, so the
# only /api answer this cache can hand out is the one for a visitor with no cookie at all.
map \$uri \$${ZONE}_api_cookie { default ""; "~^/api/" \$http_cookie; }
EOF
{
cat <<EOF
# Written by scripts/nginx-page-cache.sh (deed-commerce). Remove with: bash scripts/nginx-page-cache.sh --off
proxy_cache $ZONE;
proxy_cache_methods GET HEAD;
proxy_cache_key "\$scheme|\$host|\$request_uri|\$${ZONE}_lang|\$${ZONE}_enc|\$${ZONE}_pic";
proxy_set_header Accept-Encoding \$${ZONE}_enc;
# How long a page is kept is decided here (10 seconds), not by the shop's own longer figure
# (X-Accel-Expires, where the shop sends it, says the same 10 seconds);
# WHAT may be kept is still the shop's say (the maps), and an answer with Set-Cookie is never kept.
proxy_ignore_headers Cache-Control Expires Vary;
proxy_cache_valid 200 10s;
proxy_no_cache \$${ZONE}_private \$${ZONE}_varies \$http_rsc \$${ZONE}_api_cookie;
# The router's in-app navigation requests (they carry an "rsc" header) always go to the shop.
proxy_cache_bypass \$http_rsc \$${ZONE}_api_cookie;
# A page that has run out is asked for again before it is handed out: refreshing it in the background gave
# the first visitor the old copy, which on a quiet page was up to 10 minutes old (an old price). If the shop
# is down or restarting, the copy in hand is still handed out.
proxy_cache_use_stale error timeout http_500 http_502 http_503 http_504;
proxy_cache_background_update off;
# NOT proxy_cache_lock: it makes requests for the same address queue behind one another even when the answer
# may not be kept, which held every visitor's /api/session (same address for all) up to 5 seconds in testing.
proxy_cache_lock off;
EOF
[ "$SHOW_STATUS" = 1 ] && echo 'add_header X-Deed-Cache $upstream_cache_status always;'
} > "$SNIPPET"
echo "Wrote $HTTP_CONF and $SNIPPET."

say "3/4 Site file"
if is_on; then
  echo "Already included in $SITE; left as it is."
else
  # After each place requests are handed to the shop.
  awk -v inc="$INCLUDE_LINE" '
    { print }
    /^[[:space:]]*proxy_pass[[:space:]]+http:\/\/(127\.0\.0\.1:[0-9]+|[A-Za-z0-9_]+);/ { match($0, /^[[:space:]]*/); printf "%s%s\n", substr($0, 1, RLENGTH), inc }
  ' "$BACKUP" > "$SITE"
  echo "Added \"$INCLUDE_LINE\" in $PASSES place(s). The file as it was: $BACKUP"
fi

say "4/4 Check and reload"
check_and_reload
echo "On. Each cacheable page is now handed out by Nginx for 10 seconds at a time."
[ "$SHOW_STATUS" = 1 ] && echo "To see it: curl -sI https://YOUR-SHOP/ | grep -i x-deed-cache   (MISS the first time, then HIT)"
echo "To switch it off: bash scripts/nginx-page-cache.sh --off"
