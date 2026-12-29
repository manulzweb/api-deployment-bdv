#!/usr/bin/env bash
# Both copies: the database and then the file volumes.
#
#   ./scripts/backup/backup.sh [folder]        # default: BACKUP_DIR or /var/backups/bdv
set -euo pipefail

# The database goes first: every file it names was already on disk.
"$(dirname "$0")/backup-db.sh" "$@"
"$(dirname "$0")/backup-volumes.sh" "$@"
