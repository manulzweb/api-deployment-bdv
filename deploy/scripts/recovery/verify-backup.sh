#!/usr/bin/env bash
# Restore rehearsal: loads database.dump into a temporary PostgreSQL that is
# removed afterwards. The installed database is never touched.
#
#   ./scripts/recovery/verify-backup.sh <folder of the database copy>
set -euo pipefail

copy=${1:?Usage: ./scripts/recovery/verify-backup.sh <folder of the database copy>}
copy=$(cd "$copy" && pwd)
cd "$(dirname "$0")/../.."
[ -f "$copy/database.dump" ] || { echo "No database.dump in $copy." >&2; exit 1; }
(cd "$copy" && sha256sum --check --quiet SHA256SUMS)

version=${PG_VERSION:-$(sed -n 's/^PG_VERSION=//p' .env 2>/dev/null | tail -n 1 || true)}
name=bdv-restore-check-$$
# -v removes the anonymous volume of this container only.
trap 'docker rm -f -v "$name" >/dev/null 2>&1 || true' EXIT
# No port is published and no volume is kept.
docker run -d --name "$name" --network none -e POSTGRES_HOST_AUTH_METHOD=trust \
  "postgres:${version:-16}-alpine" >/dev/null

query() { docker exec "$name" psql -h 127.0.0.1 -U postgres -d postgres -Atc "$1"; }
for _ in $(seq 1 60); do
  query 'SELECT 1' >/dev/null 2>&1 && break
  sleep 1
done
query 'SELECT 1' >/dev/null || { docker logs --tail 20 "$name" >&2; exit 1; }

# Owners and grants are left out: the temporary server does not have the roles.
docker exec -i "$name" pg_restore -h 127.0.0.1 -U postgres -d postgres \
  --no-owner --no-privileges --exit-on-error <"$copy/database.dump"

ies=$(query 'SELECT count(*) FROM public.ies')
schemas=$(query "SELECT count(*) FROM pg_namespace WHERE nspname LIKE 'ies\_%'")
users=$(query 'SELECT count(*) FROM public."user"')
echo "Restore OK: $ies IES, $schemas IES schemas, $users users."
