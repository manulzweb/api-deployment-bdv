#!/bin/sh
# Structure checks for the layered architecture (controller -> service -> repository).
# See specs/architecture.md.
cd "$(dirname "$0")/.." || exit 1

fail=0
err() {
  echo "check-structure: $1" >&2
  fail=1
}

# Infrastructure modules: no controller or service of their own.
is_infrastructure() {
  [ "$1" = "mail" ]
}

# (a) every module has its module file, a controller and a service
#     (at the module root or under controllers/ and services/)
for dir in src/modules/*/; do
  name=$(basename "$dir")
  [ -f "$dir$name.module.ts" ] || err "src/modules/$name is missing $name.module.ts"
  is_infrastructure "$name" && continue
  [ -f "$dir$name.controller.ts" ] || [ -f "${dir}controllers/$name.controller.ts" ] ||
    err "src/modules/$name is missing $name.controller.ts"
  [ -f "$dir$name.service.ts" ] || [ -f "${dir}services/$name.service.ts" ] ||
    ls "${dir}services/"*.service.ts >/dev/null 2>&1 ||
    err "src/modules/$name is missing $name.service.ts"
done

# (b) controllers must not touch repositories, Prisma or the database layer
for f in $(find src -name '*.controller.ts'); do
  if grep -En "from ['\"][^'\"]*(/repositories/|/generated/|/database/|@prisma/)" "$f" >/dev/null; then
    err "$f: controllers must not import repositories, Prisma or src/database"
  fi
done

# (c) services must stay HTTP-agnostic
for f in $(find src -name '*.service.ts'); do
  if grep -En "from ['\"]express['\"]|@Req\(|@Res\(" "$f" >/dev/null; then
    err "$f: services must not import express or use @Req()/@Res()"
  fi
done

# (d) dto files only hold types inferred from the Zod schemas
for f in $(find src -path '*/dto/*.ts'); do
  if grep -En "^export (class|const|function)" "$f" >/dev/null; then
    err "$f: dto files must only export types (z.infer of a schema)"
  fi
done

# (e) schemas are plain Zod: no Nest, no services, no repositories
for f in $(find src -path '*/schemas/*.schema.ts'); do
  if grep -En "from ['\"](@nestjs/[^'\"]*|[^'\"]*\.(service|controller|repository)\.js)['\"]" "$f" >/dev/null; then
    err "$f: schemas must not import Nest, services, controllers or repositories"
  fi
done

# (f) repositories must not depend on services or controllers
for f in $(find src -path '*/repositories/*.ts'); do
  # src/database/prisma.service.js is the database client, not a feature service.
  if grep -En "from ['\"][^'\"]*\.(service|controller)\.js['\"]" "$f" |
    grep -v '/database/prisma.service.js' >/dev/null; then
    err "$f: repositories must not import .service.js or .controller.js"
  fi
done

# (i) mappers are plain functions: no Nest, services, repositories or Prisma client
for f in $(find src -path '*/mapper/*.mapper.ts'); do
  if grep -En "from ['\"](@nestjs/[^'\"]*|[^'\"]*\.(service|controller|repository)\.js|[^'\"]*/database/[^'\"]*)['\"]" "$f" >/dev/null; then
    err "$f: mappers must not import Nest, services, controllers, repositories or src/database"
  fi
done

# (g) cross-cutting pieces live in src/common, grouped by kind
for kind in decorators enums guards interceptors filters; do
  for dir in src/modules/*/"$kind"; do
    [ -d "$dir" ] && err "$dir: $kind belong in src/common/$kind"
  done
done

# (h) src/common does not depend on the feature modules
for f in $(find src/common -name '*.ts'); do
  if grep -En "from ['\"][^'\"]*/modules/" "$f" >/dev/null; then
    err "$f: src/common must not import from src/modules"
  fi
done

[ "$fail" -eq 0 ] || exit 1
echo "check-structure: ok"
