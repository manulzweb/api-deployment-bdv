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

Mientras un esquema migra, su IES sale de las vistas `public.v_*`; las demás siguen. Si la migración falla, queda fuera hasta que se repare (ver [Universidad apartada](#universidad-apartada)). En Docker, el servicio `tenant-migrator` crea los esquemas de las IES nuevas.

### Universidad apartada

Una IES está apartada cuando sus tablas existen y las vistas consolidadas no las leen: está migrando, su migración falló o falta una vista. La API la trata como **no disponible** si además ya había funcionado (`schema_provisioned_at`): una IES nueva que aún se aprovisiona no tiene datos y no bloquea nada.

| Dónde                                                 | Qué ocurre                                       |
| ----------------------------------------------------- | ------------------------------------------------ |
| Listados, totales y panel que incluyan a la IES       | `503` con `IES_DATA_UNAVAILABLE`                 |
| Las mismas consultas filtradas por otra IES           | Funcionan                                        |
| Lecturas y escrituras de los datos de la IES apartada | `503` con `IES_DATA_UNAVAILABLE`                 |
| Reportes que la incluyan                              | No se generan; se reintentan y, si sigue, fallan |
| Cierre del periodo                                    | `409` para esa IES, y para el cierre general     |
| Cambiar el calendario o la política de riesgo         | `409`                                            |

El detalle para el frontend está en [`docs/api/disponibilidad-de-datos.md`](../api/disponibilidad-de-datos.md).
