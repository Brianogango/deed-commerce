#!/usr/bin/env bash
# Sets up the Deed shop on the Contabo server next to the ERPs, without touching them.
# Adds: a PostgreSQL user and database, /var/www/<name>, a PM2 process, an Nginx site with HTTPS,
# and the daily cron job. Safe to run again: steps already done are skipped.
#
# Usage (as root on the server):
#   DOMAIN=shop-test.deed.co.ke NAME=deed-commerce-test PORT=3100 bash server-setup.sh
#   Add SITE_ENV=staging when the shop runs on the test ERP but its domain doesn't say "test".
#
# Before you run it: point DOMAIN's DNS A record at this server, and wait until
#   dig +short DOMAIN   shows this server's IP.
set -euo pipefail

DOMAIN="${DOMAIN:?Set DOMAIN, e.g. DOMAIN=shop-test.deed.co.ke}"
NAME="${NAME:-deed-commerce}"
PORT="${PORT:-3100}"
REPO="${REPO:-https://github.com/Brianogango/deed-commerce.git}"
BRANCH="${BRANCH:-main}"
EMAIL="${CERT_EMAIL:-}"            # optional: email for certificate expiry notices
DIR="/var/www/$NAME"
DB="${NAME//-/_}"
ENV_FILE="$DIR/.env"

say() { printf '\n\033[1;36m== %s\033[0m\n' "$*"; }
die() { printf '\n\033[1;31m!! %s\033[0m\n' "$*"; exit 1; }

[ "$(id -u)" = 0 ] || die "Run as root."

say "1/9 Checks"
command -v node >/dev/null || die "Node.js is not installed."
NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]')
[ "$NODE_MAJOR" -ge 20 ] || die "Node $(node -v) is too old; the shop needs 20.9 or newer."
command -v pm2 >/dev/null || die "PM2 is not installed."
command -v nginx >/dev/null || die "Nginx is not installed."
command -v psql >/dev/null || die "PostgreSQL client is not installed."
if ss -ltn "( sport = :$PORT )" | grep -q ":$PORT"; then
  pm2 describe "$NAME" >/dev/null 2>&1 || die "Port $PORT is already used by something else. Pick another: PORT=3110"
fi
SERVER_IP=$(curl -s4 https://ifconfig.me || true)
DNS_IP=$(getent ahostsv4 "$DOMAIN" | awk 'NR==1{print $1}' || true)
[ -n "$DNS_IP" ] || die "$DOMAIN has no DNS record yet. Add an A record pointing to $SERVER_IP and try again."
[ "$DNS_IP" = "$SERVER_IP" ] || die "$DOMAIN points to $DNS_IP, not this server ($SERVER_IP). Fix the DNS A record first."
echo "Node $(node -v), port $PORT free, $DOMAIN points here. OK."

say "2/9 Database ($DB)"
if sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='$DB'" | grep -q 1; then
  echo "Database user $DB already exists; keeping it."
  DB_PASS=""
else
  DB_PASS=$(openssl rand -hex 24)
  sudo -u postgres psql -q -c "CREATE ROLE $DB LOGIN PASSWORD '$DB_PASS';"
  echo "Created database user $DB."
fi
if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='$DB'" | grep -q 1; then
  sudo -u postgres psql -q -c "CREATE DATABASE $DB OWNER $DB;"
  echo "Created database $DB."
fi

say "3/9 Code in $DIR"
if [ -d "$DIR/.git" ]; then
  git -C "$DIR" fetch -q origin "$BRANCH" && git -C "$DIR" checkout -q "$BRANCH" && git -C "$DIR" pull -q --ff-only
else
  git clone -q -b "$BRANCH" "$REPO" "$DIR" || die "Couldn't clone $REPO. If the repo is private, set it up the same way the ERP pulls (deploy key or token), then run again."
fi

say "4/9 Settings ($ENV_FILE)"
if [ -f "$ENV_FILE" ]; then
  echo "Keeping the existing .env (not overwritten)."
  [ -z "$DB_PASS" ] || die "The database user is new but .env already exists. Put the new password in DATABASE_URL by hand, or delete .env and run again."
else
  [ -n "$DB_PASS" ] || die "The database user $DB already exists but there's no .env. Reset its password: sudo -u postgres psql -c \"ALTER ROLE $DB PASSWORD 'new'\" and write DATABASE_URL by hand."
  rnd() { openssl rand -hex 32; }
  # staging: shows the test-site banner and keeps search engines out. Pass SITE_ENV=staging for a shop on the test ERP.
  if [ -z "${SITE_ENV:-}" ]; then
    SITE_ENV=production
    case "$DOMAIN" in *test*|*staging*|*dev*) SITE_ENV=staging ;; esac
  fi
  umask 077
  cat > "$ENV_FILE" <<EOF
# Written by server-setup.sh on $(date -u +%F). Lives only on this server, never in git.
SITE_ENV=$SITE_ENV
SITE_URL=https://$DOMAIN
NODE_ENV=production
PORT=$PORT

# ---- Fill these in, then run:  pm2 restart $NAME --update-env ----
# The ERP this shop sells from (the test ERP for a test shop), and a Partner API key from
# ERP → Settings → Partner API with "Online store" ticked.
ERP_BASE_URL=
ERP_API_KEY=
# Shown in the ERP under E-commerce → Settings → Store connection; paste the same value there.
ERP_WEBHOOK_SECRET=$(rnd)
STORE_PHASE=3
STORE_LOCATIONS=
DELIVERY_FEE_NAIROBI=
STORE_WHATSAPP=
STORE_PHONE_DISPLAY=
STORE_EMAIL=
SMS_PROVIDER=
EMAIL_PROVIDER=
RESEND_API_KEY=
EMAIL_FROM=
ANTHROPIC_API_KEY=
CARD_PROVIDER_HOSTS=
FINANCING_PARTNER_HOSTS=

# ---- Generated; leave as they are ----
DATABASE_URL=postgresql://$DB:$DB_PASS@127.0.0.1:5432/$DB
OTP_SECRET=$(rnd)
BUSINESS_MFA_KEY=$(rnd)
CRON_SECRET=$(rnd)
INDEXNOW_KEY=$(openssl rand -hex 16)
EOF
  umask 022
  echo "Wrote $ENV_FILE with generated secrets. Fill in the ERP lines after setup."
fi

say "5/9 Install and database tables"
cd "$DIR"
npm ci --no-audit --no-fund
# Settings are loaded only for these two commands (a subshell): exported into this script, they'd be
# copied into the PM2 process, and blank values there override what's later filled into .env.
( set -a; . "$ENV_FILE"; set +a; npx prisma generate && npx prisma migrate deploy )

say "6/9 Build (a few minutes; the ERPs keep running)"
NODE_OPTIONS=--max-old-space-size=3072 nice -n 10 npm run build

say "7/9 PM2 process $NAME on port $PORT"
if pm2 describe "$NAME" >/dev/null 2>&1; then
  # Started fresh so it reads .env itself (a restart keeps the environment PM2 stored).
  pm2 delete "$NAME" >/dev/null
fi
pm2 start npm --name "$NAME" --cwd "$DIR" -- start -- -p "$PORT"
pm2 save >/dev/null
sleep 4
curl -fsS -o /dev/null "http://127.0.0.1:$PORT/" && echo "Shop answers on port $PORT." || echo "Shop didn't answer yet; check: pm2 logs $NAME"

say "8/9 Nginx site and HTTPS for $DOMAIN"
SITE="/etc/nginx/sites-available/$NAME"
if [ ! -f "$SITE" ]; then
  cat > "$SITE" <<EOF
server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN;
    client_max_body_size 12m;

    location / {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 60s;
    }
}
EOF
  ln -sf "$SITE" "/etc/nginx/sites-enabled/$NAME"
fi
nginx -t || die "Nginx config test failed; nothing was reloaded, the ERPs are unaffected. Remove $SITE and tell Claude the error."
systemctl reload nginx
command -v certbot >/dev/null || apt-get install -y -q certbot python3-certbot-nginx
if [ -n "$EMAIL" ]; then CB_MAIL=(-m "$EMAIL"); else CB_MAIL=(--register-unsafely-without-email); fi
certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --redirect "${CB_MAIL[@]}" || echo "Certificate step failed; the site works on http for now. Run again once DNS has settled."

say "9/9 Daily job"
CRON_LINE="15 3 * * * . $ENV_FILE; curl -fsS -H \"Authorization: Bearer \$CRON_SECRET\" https://$DOMAIN/api/cron/daily >/dev/null 2>&1 # $NAME"
( crontab -l 2>/dev/null | grep -v "# $NAME\$" ; echo "$CRON_LINE" ) | crontab -
echo "Daily job set for 03:15 server time."

say "Done: https://$DOMAIN"
cat <<EOF
Next:
  1. nano $ENV_FILE   → fill ERP_BASE_URL, ERP_API_KEY, contact numbers, SMS and email.
  2. pm2 delete $NAME && cd $DIR && pm2 start npm --name $NAME -- start -- -p $PORT && pm2 save
  3. In the ERP: E-commerce → Settings → Store connection: store URL https://$DOMAIN,
     webhook https://$DOMAIN/api/webhooks/erp, secret = ERP_WEBHOOK_SECRET from $ENV_FILE.
Updating later:  cd $DIR && git pull && npm ci && npx prisma migrate deploy && npm run build && pm2 restart $NAME
(After changing .env, start it fresh as in step 2: a restart keeps PM2's stored settings.)
EOF
