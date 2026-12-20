#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
test -f /opt/fullstack/.env || { echo 'Missing deployment environment file; run the GitHub Actions deployment.' >&2; exit 1; }
# Also serialize manual deployments on the host.
exec 9>/opt/fullstack/deploy.lock
flock -w 1200 9

compose=(docker compose --env-file /opt/fullstack/.env -f compose.production.yml)
"${compose[@]}" config --quiet
"${compose[@]}" build --pull
# Check the new web image's Caddyfile before it replaces the running site.
"${compose[@]}" run --rm --no-deps -T web caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
"${compose[@]}" up -d --wait --wait-timeout 120 db

# Database backup before migrations; the last 7 are kept.
backups=/opt/fullstack/backups
mkdir -p "$backups"
backup="$backups/app_db-$(date -u +%Y%m%d-%H%M%S).dump"
(umask 077 && "${compose[@]}" exec -T db pg_dump -U app -d app_db --format=custom > "$backup.partial")
mv "$backup.partial" "$backup"
ls -1t "$backups"/app_db-*.dump | tail -n +8 | xargs -r rm -f --

"${compose[@]}" run --rm --no-deps backend npm run db:migrate
# Creates the club and admin only if missing; safe to run on every deployment.
"${compose[@]}" run --rm --no-deps backend npm run db:seed:prod
"${compose[@]}" up -d --remove-orphans --wait --wait-timeout 120
ln -sfn "$PWD" /opt/fullstack/current

# Images replaced by this build, and build cache older than a week.
docker image prune -f >/dev/null
docker builder prune -f --filter until=168h >/dev/null
echo "Deployed $(basename "$PWD")"
