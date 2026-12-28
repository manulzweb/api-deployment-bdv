#!/usr/bin/env bash
# Copies the database and the evidence files while the API keeps running.
#
#   ./backup.sh [folder]        # default: BACKUP_DIR or /var/backups/bdv
#
# Each copy is a folder bdv-<date>-<time> with database.dump, evidences.tar.gz
# and SHA256SUMS. Copies older than BACKUP_KEEP_DAYS (14) are deleted, but only
# after the new one is complete.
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
cd "$(dirname "$0")"

name=bdv-$(date +%Y%m%d-%H%M%S)
partial=$root/.$name.partial
mkdir "$partial"
trap 'rm -rf "$partial"' EXIT

# The database goes first: every file it names was already on disk.
docker compose exec -T db pg_dump -U bdv -d bdv --format=custom >"$partial/database.dump"
docker compose exec -T db pg_restore --list <"$partial/database.dump" >/dev/null
docker compose run --rm -T --no-deps --entrypoint tar api \
  -C /app/storage -czf - . </dev/null >"$partial/evidences.tar.gz"
gzip -t "$partial/evidences.tar.gz"
(cd "$partial" && sha256sum database.dump evidences.tar.gz >SHA256SUMS)

mv "$partial" "$root/$name"
find "$root" -mindepth 1 -maxdepth 1 -type d \
  -name 'bdv-[0-9]*-[0-9]*' -mtime "+$keep_days" -exec rm -rf {} +

echo "Backup ready: $root/$name ($(du -sh "$root/$name" | cut -f1))"
