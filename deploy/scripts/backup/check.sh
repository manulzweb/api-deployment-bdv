#!/usr/bin/env bash
# Fails, and alerts, when the newest database or files copy is missing or older
# than BACKUP_MAX_AGE_HOURS (26). Run it from cron apart from the backup, so it
# also notices a backup that never ran.
#
#   ./scripts/backup/check.sh [folder]         # default: BACKUP_DIR or /var/backups/bdv
set -euo pipefail

root=${1:-${BACKUP_DIR:-/var/backups/bdv}}
env_file=$(dirname "$0")/../../.env
saved=$(sed -n 's/^BACKUP_MAX_AGE_HOURS=//p' "$env_file" 2>/dev/null | tail -n 1 | tr -d "'\"\r" || true)
hours=${BACKUP_MAX_AGE_HOURS:-${saved:-26}}
if [[ ! $hours =~ ^[1-9][0-9]*$ ]]; then
  echo 'BACKUP_MAX_AGE_HOURS must be a positive number of hours.' >&2
  exit 1
fi

stale=()
for kind in db files; do
  recent=$(find "$root" -mindepth 1 -maxdepth 1 -type d \
    -name "bdv-$kind-[0-9]*-[0-9]*" -mmin "-$((hours * 60))" 2>/dev/null || true)
  [ -n "$recent" ] || stale+=("$kind")
done

if [ ${#stale[@]} -gt 0 ]; then
  "$(dirname "$0")/alert.sh" "BDV has no ${stale[*]} backup from the last $hours hours in $root."
  exit 1
fi
