#!/usr/bin/env bash
# Copies the volumes with files (evidences and reports) while the API keeps running.
# The database has its own script; Redis is not copied: it holds sessions and
# queued jobs, which must not come back from the past.
#
#   ./scripts/backup/backup-volumes.sh [folder]  # default: BACKUP_DIR or /var/backups/bdv
#
# Writes bdv-files-<date>-<time> with evidences.tar.gz, reports.tar.gz and
# SHA256SUMS, and deletes the file copies older than BACKUP_KEEP_DAYS (14).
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

name=bdv-files-$(date +%Y%m%d-%H%M%S)
partial=$root/.$name.partial
mkdir "$partial"
trap 'rm -rf "$partial"' EXIT

# archive <folder inside the api container> <name of the copy>
archive() {
  docker compose run --rm -T --no-deps --entrypoint tar api \
    -C "$1" -czf - . </dev/null >"$partial/$2"
  gzip -t "$partial/$2"
}
archive /app/storage evidences.tar.gz
archive /app/report-files reports.tar.gz
(cd "$partial" && sha256sum evidences.tar.gz reports.tar.gz >SHA256SUMS)

mv "$partial" "$root/$name"
find "$root" -mindepth 1 -maxdepth 1 -type d \
  -name 'bdv-files-[0-9]*-[0-9]*' -mtime "+$keep_days" -exec rm -rf {} +

echo "Backup ready: $root/$name ($(du -sh "$root/$name" | cut -f1))"
"./scripts/backup/upload.sh" "$root/$name"
