#!/usr/bin/env bash
# Restores a copy made by backup.sh. The API is down meanwhile.
#
#   ./restore.sh <folder of the copy>
#
# The copy is loaded into a new database that replaces the current one only when
# it is complete. The previous database is renamed, not deleted, and no evidence
# file is deleted, so a mistake can be undone.
set -euo pipefail

copy=${1:?Usage: ./restore.sh <folder of the copy>}
copy=$(cd "$copy" && pwd)
cd "$(dirname "$0")"

(cd "$copy" && sha256sum --check --quiet SHA256SUMS)

echo "This replaces the current data with the copy $(basename "$copy")."
read -r -p 'Type RESTAURAR to continue: ' answer
if [ "$answer" != RESTAURAR ]; then
  echo 'Cancelled: nothing was changed.' >&2
  exit 1
fi

stamp=$(date +%Y%m%d_%H%M%S)
restored=bdv_restore_$stamp
previous=bdv_before_$stamp
sql() {
  docker compose exec -T db psql -U bdv -d postgres -v ON_ERROR_STOP=1 -q "$@" </dev/null
}

docker compose up -d --wait db
docker compose stop api worker tenant-migrator

# Until the swap, a failure leaves the current data in use.
undo() {
  echo 'The restore failed: the current database was not replaced.' >&2
  sql -c "DROP DATABASE IF EXISTS $restored" || true
  docker compose start api worker tenant-migrator || true
}
trap undo EXIT

sql -c "CREATE DATABASE $restored TEMPLATE template0"
# Roles and grants are not in the copy: the migrate job creates them below.
docker compose exec -T db pg_restore -U bdv -d "$restored" \
  --no-owner --no-privileges --exit-on-error <"$copy/database.dump"
docker compose run --rm -T --no-deps --entrypoint tar api \
  -C /app/storage -xzf - <"$copy/evidences.tar.gz"
sql --single-transaction \
  -c "ALTER DATABASE bdv RENAME TO $previous" \
  -c "ALTER DATABASE $restored RENAME TO bdv"
trap - EXIT

# Cached answers belong to the previous data.
docker compose up -d --force-recreate --no-deps redis-cache
# Runs the pending migrations and the grants, and then starts the rest. A job
# still queued from the previous data finds no record and ends.
docker compose up -d --wait api worker tenant-migrator

echo "Restored. The previous database is still there as $previous."
echo 'Once the data is checked, delete it with:'
echo "  docker compose exec db dropdb -U bdv $previous"
