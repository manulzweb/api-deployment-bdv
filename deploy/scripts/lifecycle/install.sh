#!/usr/bin/env bash
# Installs the production stack with Docker Compose: asks for the settings,
# builds, starts and creates the first administrator. Safe to run again.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
export COMPOSE_FILE=compose/docker-compose.prod.yml

fail() {
  echo "$1" >&2
  exit 1
}

# Value of a setting of .env, without the single quotes this script adds.
setting() {
  sed -n "s/^$1=//p" .env | tail -n 1 | sed "s/^'\(.*\)'$/\1/"
}

# Replaces (or adds) a setting. Single quotes keep Compose from expanding "$".
save() {
  local temporary
  temporary=$(mktemp .env.XXXXXX)
  KEY=$1 VALUE=$2 awk '
    index($0, ENVIRON["KEY"] "=") == 1 { next }
    { print }
    END { printf "%s=\047%s\047\n", ENVIRON["KEY"], ENVIRON["VALUE"] }
  ' .env >"$temporary"
  mv "$temporary" .env
}

# ask KEY "question" pattern [secret]
ask() {
  local key=$1 question=$2 pattern=$3 current answer
  current=$(setting "$key")
  # The example addresses are placeholders, not an answer.
  case $current in *example.gov.co*) current='' ;; esac
  while true; do
    if [ "${4:-}" = secret ]; then
      read -rsp "$question${current:+ [Enter keeps the saved one]}: " answer
      echo
    else
      read -rp "$question${current:+ [$current]}: " answer
    fi
    answer=${answer:-$current}
    case $answer in
      *\'*) echo 'A single quote is not allowed.' >&2 ;;
      *) [[ $answer =~ $pattern ]] && break
        echo 'That value is not valid.' >&2 ;;
    esac
  done
  save "$key" "$answer"
}

command -v openssl >/dev/null || fail 'Install OpenSSL first.'
docker compose version >/dev/null 2>&1 || fail 'Install Docker with Compose v2 first.'
docker info >/dev/null 2>&1 || fail 'Docker is not running, or this user cannot use it.'

[ -e .env ] || ./scripts/lifecycle/init-env.sh

ask DATABASE_OWNER_URL 'Database URL of the owner (postgresql://...)' '^postgres(ql)?://[^ ]+$' secret
ask DATABASE_URL 'Database URL of the application (postgresql://bdv_app:...)' '^postgres(ql)?://bdv_app:[^@ ]+@[^ ]+$' secret
# The migration job creates bdv_app with the password of that URL, decoded.
password=$(setting DATABASE_URL)
password=${password#*://bdv_app:}
password=${password%%@*}
save DB_APP_PASSWORD "$(printf '%b' "${password//%/\\x}")"
ask BETTER_AUTH_URL 'Public address of the API (https://api.domain)' '^https://[^/ ]+$'
ask FRONTEND_URL 'Public address of the web app (https://domain)' '^https://[^/ ]+$'
ask SMTP_HOST 'SMTP server' '^[^ ]+$'
ask SMTP_PORT 'SMTP port (587 or 465)' '^[0-9]+$'
ask SMTP_USER 'SMTP user (empty if none)' '.*'
ask SMTP_PASS 'SMTP password (empty if none)' '.*' secret
ask SMTP_FROM 'Sender address' '^[^ ]+@[^ ]+$'

echo 'Building and starting; the first time takes several minutes.'
docker compose up -d --build api worker tenant-migrator </dev/null
# Only the API serves requests: wait for it.
docker compose up -d --wait api </dev/null
docker compose exec -T api node -e \
  "fetch('http://127.0.0.1:3000/health/ready').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" </dev/null ||
  fail 'The API started but is not ready: docker compose logs api'
echo 'The API is ready.'
./scripts/monitoring/check-tenants.sh ||
  fail 'INSTALLATION INCOMPLETE: some IES failed to migrate.'

read -rp 'Email of the first administrator (empty to skip): ' email
if [ -n "$email" ]; then
  read -rp 'Full name: ' name
  docker compose exec -T api node dist/create-admin.js --email "$email" --name "$name" </dev/null ||
    echo 'The administrator was not created: see the message above.' >&2
fi

cat <<'END'

Still to do (see README.md):
  1. Put the HTTPS proxy in front of 127.0.0.1:3000.
  2. Schedule the daily backup and take each copy to another machine.
  3. Keep a copy of deploy/.env somewhere safe.
END
