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

Una IES está apartada cuando sus tablas existen y las vistas consolidadas no las leen: está migrando, su migración falló o falta una vista. Lo calcula `public.bdv_ies_missing_from_views()`.

| Dónde                               | Qué ocurre                                                                                     |
| ----------------------------------- | ---------------------------------------------------------------------------------------------- |
| Listados, panel y demás `GET`       | Cabecera `X-Incomplete-Ies` con los ids, separados por comas; el operador solo ve el de su IES |
| Reportes                            | El encabezado del Excel dice «DATOS INCOMPLETOS, faltan: …»                                    |
| Cierre del periodo                  | `409` para esa IES, y para el cierre general si esa IES aún no lo cerró                        |
| Cambiar el calendario de un periodo | `409`: no se sabe qué ventanas de autorreporte ya tienen respuestas                            |
| Cambiar la política de riesgo       | `409` si falta una IES a la que se aplica: sus riesgos no se podrían recalcular                |

La cabecera se calcula como mucho cada 5 s, así que puede tardar ese tiempo en aparecer o desaparecer.
