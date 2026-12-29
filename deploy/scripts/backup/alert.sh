#!/usr/bin/env bash
# Reports a backup problem: always to stderr and, if BACKUP_ALERT_COMMAND
# (environment or .env) is set, to that command with the message as argument.
#
#   ./scripts/backup/alert.sh <message>
set -euo pipefail

message=${1:?Usage: ./scripts/backup/alert.sh <message>}
echo "$message" >&2

cd "$(dirname "$0")/../.."
command=${BACKUP_ALERT_COMMAND:-$(sed -n 's/^BACKUP_ALERT_COMMAND=//p' .env 2>/dev/null | tail -n 1 | tr -d "'\"\r" || true)}
[ -n "$command" ] || exit 0
"$command" "$message" || echo 'BACKUP_ALERT_COMMAND failed.' >&2
