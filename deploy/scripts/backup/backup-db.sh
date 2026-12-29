#!/usr/bin/env bash
# Copies the database while the API keeps running.
#
#   ./scripts/backup/backup-db.sh [folder]     # default: BACKUP_DIR or /var/backups/bdv
#
# Writes bdv-db-<date>-<time> with database.dump and SHA256SUMS, and deletes the
# database copies older than BACKUP_KEEP_DAYS (14) once the new one is complete.
set -euo pipefail
umask 077

root=${1:-${BACKUP_DIR:-/var/backups/bdv}}
keep_days=${BACKUP_KEEP_DAYS:-14}
if [[ ! $keep_days =~ ^[1-9][0-9]*$ ]]; then
  echo 'BACKUP_KEEP_DAYS must be a positive number of days.' >&2
  exit 1
fi
mkdir -p "$root"
root=$(cd "$root" && pwd)
cd "$(dirname "$0")/../.."
export COMPOSE_FILE=compose/docker-compose.prod.yml

name=bdv-db-$(date +%Y%m%d-%H%M%S)
partial=$root/.$name.partial
mkdir "$partial"
trap 'rm -rf "$partial"' EXIT

# pg_dump runs in a temporary container. PG_VERSION must not be older than the
# server.
url=$(sed -n 's/^DATABASE_OWNER_URL=//p' .env 2>/dev/null | tail -n 1 | tr -d "'")
version=$(sed -n 's/^PG_VERSION=//p' .env 2>/dev/null | tail -n 1)
[ -n "$url" ] || { echo 'DATABASE_OWNER_URL is missing in deploy/.env.' >&2; exit 1; }

# The URL travels in the environment, so it does not show in the process list.
client() {
  URL=$url docker run --rm -i -e URL \
    --add-host=host.docker.internal:host-gateway \
    "postgres:${version:-16}-alpine" sh -c "$1"
}

client 'pg_dump "$URL" --format=custom' </dev/null >"$partial/database.dump"
client 'pg_restore --list' <"$partial/database.dump" >/dev/null
(cd "$partial" && sha256sum database.dump >SHA256SUMS)

mv "$partial" "$root/$name"
find "$root" -mindepth 1 -maxdepth 1 -type d \
  -name 'bdv-db-[0-9]*-[0-9]*' -mtime "+$keep_days" -exec rm -rf {} +

echo "Backup ready: $root/$name ($(du -sh "$root/$name" | cut -f1))"
"./scripts/backup/upload.sh" "$root/$name"
