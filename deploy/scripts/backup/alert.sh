#!/usr/bin/env bash
# Reports a backup problem: always to stderr and, if BACKUP_ALERT_COMMAND
# (environment or .env) is set, to that command with the message as argument.
#
#   ./scripts/backup/alert.sh <message>
set -euo pipefail

message=${1:?Usage: ./scripts/backup/alert.sh <message>}
echo "$message" >&2

cd "$(dirname "$0")/../.."
# ALERT_COMMAND serves every alert; BACKUP_ALERT_COMMAND still works.
setting() { sed -n "s/^$1=//p" .env 2>/dev/null | tail -n 1 | tr -d "'\"\r" || true; }
command=${ALERT_COMMAND:-$(setting ALERT_COMMAND)}
command=${command:-${BACKUP_ALERT_COMMAND:-$(setting BACKUP_ALERT_COMMAND)}}
[ -n "$command" ] || exit 0
"$command" "$message" || echo 'The alert command failed.' >&2
