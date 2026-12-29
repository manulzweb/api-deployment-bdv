#!/usr/bin/env bash
# Both copies: the database and then the file volumes.
#
#   ./scripts/backup/backup.sh [folder]        # default: BACKUP_DIR or /var/backups/bdv
#
# One failing does not stop the other. Any failure ends with an error and, if
# BACKUP_ALERT_COMMAND is set, runs it with the message.
set -euo pipefail

here=$(dirname "$0")
failed=()

# The database goes first: every file it names was already on disk.
"$here/backup-db.sh" "$@" || failed+=(database)
"$here/backup-volumes.sh" "$@" || failed+=(files)

if [ ${#failed[@]} -gt 0 ]; then
  "$here/alert.sh" "BDV backup failed: ${failed[*]}."
  exit 1
fi
