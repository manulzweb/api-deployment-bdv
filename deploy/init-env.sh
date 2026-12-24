#!/usr/bin/env bash
# Creates deploy/.env from .env.example with every key generated.
# It never replaces an existing file: its keys open the current database.
set -euo pipefail
umask 077
cd "$(dirname "$0")"

if [ -e .env ]; then
  echo 'deploy/.env already exists: nothing was changed.' >&2
  exit 1
fi

temporary=$(mktemp .env.XXXXXX)
trap 'rm -f "$temporary"' EXIT
while IFS= read -r line; do
  case "$line" in
    POSTGRES_PASSWORD= | DB_APP_PASSWORD= | REDIS_PASSWORD= | BETTER_AUTH_SECRET= | COOKIE_SECRET=)
      key=$(openssl rand -hex 32)
      line="$line$key"
      ;;
  esac
  printf '%s\n' "$line"
done <.env.example >"$temporary"
mv "$temporary" .env

echo 'Created deploy/.env. Now fill in the addresses and the SMTP server.'
