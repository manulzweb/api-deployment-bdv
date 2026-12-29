#!/usr/bin/env bash
# Fails, and raises an alert, when an IES was left behind by a migration.
# Run it from cron to notice failures between deployments.
#
#   ./scripts/monitoring/check-tenants.sh
set -euo pipefail

cd "$(dirname "$0")/../.."
export COMPOSE_FILE=${COMPOSE_FILE:-compose/docker-compose.prod.yml}

if ! output=$(docker compose run --rm --no-deps -T migrate node scripts/check-tenants.ts </dev/null 2>&1); then
  ./scripts/backup/alert.sh "BDV: universities not up to date. $output"
  exit 1
fi
