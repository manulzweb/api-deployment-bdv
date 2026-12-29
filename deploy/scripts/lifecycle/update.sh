#!/usr/bin/env bash
# Updates the production stack: backup, new code, new images, restart.
#
#   sudo ./scripts/lifecycle/update.sh <tag or commit> [backup folder]
set -euo pipefail

# Everything runs from main: the checkout below may replace this very file.
main() {
  cd "$(dirname "$0")/../.."
export COMPOSE_FILE=compose/docker-compose.prod.yml
  local target=${1:-} backups=${2:-} previous label
  if [ -z "$target" ]; then
    echo 'Usage: sudo ./scripts/lifecycle/update.sh <tag or commit> [backup folder]' >&2
    exit 1
  fi
  [ -e .env ] || { echo 'No deploy/.env: run ./scripts/lifecycle/install.sh first.' >&2; exit 1; }
  if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    echo 'There are local changes in the repository: nothing was done.' >&2
    exit 1
  fi

  git fetch --tags origin
  git rev-parse --verify --quiet "$target^{commit}" >/dev/null ||
    { echo "Unknown version: $target (for a branch use origin/<name>)." >&2; exit 1; }

  ./scripts/backup/backup.sh ${backups:+"$backups"}

  previous=$(sed -n 's/^BDV_VERSION=//p' .env | tail -n 1)
  git checkout --quiet --detach "$target"
  # One image tag per version, so the previous one stays for a rollback.
  label=$(git describe --tags --exact-match 2>/dev/null || git rev-parse --short HEAD)
  if grep -q '^BDV_VERSION=' .env; then
    sed -i "s/^BDV_VERSION=.*/BDV_VERSION=$label/" .env
  else
    printf 'BDV_VERSION=%s\n' "$label" >>.env
  fi

  docker compose build
  # The old migrator must not run beside the migrations of the new version.
  docker compose stop tenant-migrator
  if ! docker compose up -d api worker tenant-migrator; then
    docker compose start tenant-migrator
    echo 'The update failed; the previous migrator is running again.' >&2
    exit 1
  fi
  # Only the API serves requests: wait for it.
  docker compose up -d --wait api
  if ! ./scripts/monitoring/check-tenants.sh; then
    echo "UPDATE INCOMPLETE: $label runs, but some IES failed to migrate." >&2
    exit 1
  fi
  echo "Updated to $label (before: ${previous:-local})."
  echo 'To go back, see "Actualizar" in README.md: migrations are not undone.'
}

main "$@"
exit
