#!/usr/bin/env bash
# Restores the files (evidences and reports) of a copy made by backup-volumes.sh.
# The database is restored by its administrator, with database.dump.
#
#   ./scripts/recovery/restore.sh <folder of the files copy>
#
# No file is deleted: the ones of the copy are written over the current ones.
set -euo pipefail

copy=${1:?Usage: ./scripts/recovery/restore.sh <folder of the files copy>}
copy=$(cd "$copy" && pwd)
cd "$(dirname "$0")/../.."
export COMPOSE_FILE=compose/docker-compose.prod.yml

[ -f "$copy/evidences.tar.gz" ] || { echo "No evidences.tar.gz in $copy." >&2; exit 1; }
(cd "$copy" && sha256sum --check --quiet SHA256SUMS)

# extract <copy> <folder inside the api container>: skipped if not in the copy.
extract() {
  [ -f "$copy/$1" ] || return 0
  docker compose run --rm -T --no-deps --entrypoint tar api -C "$2" -xzf - <"$copy/$1"
}
extract evidences.tar.gz /app/storage
extract reports.tar.gz /app/report-files
echo 'Files restored.'
