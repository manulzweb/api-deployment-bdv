#!/usr/bin/env bash
# Sends a finished copy to BACKUP_REMOTE with rclone. Without it, does nothing.
#
#   ./scripts/backup/upload.sh <folder of the copy>
#
# BACKUP_REMOTE (environment or .env) is an rclone destination such as
# "drive:bdv" or "s3:bucket/bdv". The remote is configured with `rclone config`
# by the user that runs the backup.
set -euo pipefail

copy=$(cd "${1:?Usage: ./scripts/backup/upload.sh <folder of the copy>}" && pwd)
cd "$(dirname "$0")/../.."
export COMPOSE_FILE=compose/docker-compose.prod.yml

remote=${BACKUP_REMOTE:-$(sed -n 's/^BACKUP_REMOTE=//p' .env 2>/dev/null | tail -n 1)}
[ -n "$remote" ] || exit 0
command -v rclone >/dev/null ||
  { echo 'BACKUP_REMOTE is set but rclone is not installed.' >&2; exit 1; }

rclone copy "$copy" "${remote%/}/$(basename "$copy")"
echo "Uploaded to ${remote%/}/$(basename "$copy")"
