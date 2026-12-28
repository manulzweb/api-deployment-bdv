# Un esquema por IES

PostgreSQL tiene un esquema `public` compartido y un esquema `ies_*` por institución ([ADR-004](../architecture/adr/ADR-004-one-schema-per-ies.md)).

## Cómo llega la API a los datos de una IES

- `TenantPrismaService` devuelve el cliente ligado al esquema de la IES.
- Si la IES no existe o su esquema no está migrado, lanza `IesSchemaNotFoundError`.
- El nombre del esquema cumple `^ies_[a-z0-9_]{2,40}$`.
- Las transacciones de una IES usan `TenantTransactionRunner`.

## Crear y migrar esquemas

La API corre con un rol sin DDL: los esquemas los crea `scripts/migrate-tenants.ts`, desde `app/`.

```sh
npm run db:migrate           # primero, el esquema public
npm run db:migrate:tenants   # después, cada IES
```

Antes de migrar un esquema elimina las vistas `public.v_*` que leen sus tablas, y las reconstruye al final. En Docker, el servicio `tenant-migrator` crea los esquemas de las IES nuevas.
