#!/bin/sh
# Creates a new migration for the IES schemas (prisma/tenant) from the changes
# made to prisma/tenant/schema.prisma.
#
#   sh scripts/new-tenant-migration.sh add_something
#
# "prisma migrate dev" cannot be used for the tenant schema: its foreign keys to
# "public" break Prisma's introspection. This script compares the schema.prisma
# of the last commit with the current one instead.
# Review the generated SQL, then apply it with: node scripts/migrate-tenants.ts
set -eu
cd "$(dirname "$0")/.." || exit 1

name="${1:?usage: sh scripts/new-tenant-migration.sh <name>}"
case "$name" in
  *[!a-z0-9_]*) echo "Use only lowercase letters, digits and _ in the name." >&2; exit 1 ;;
esac

previous=$(mktemp)
trap 'rm -f "$previous"' EXIT
git show HEAD:./prisma/tenant/schema.prisma > "$previous"

dir="prisma/tenant/migrations/$(date -u +%Y%m%d%H%M%S)_$name"
mkdir -p "$dir"
DATABASE_URL="${DATABASE_URL:-postgresql://localhost/unused}" npx --no-install prisma migrate diff \
  --config prisma.tenant.config.ts \
  --from-schema "$previous" \
  --to-schema prisma/tenant/schema.prisma \
  --script > "$dir/migration.sql"
echo "Created $dir/migration.sql"
