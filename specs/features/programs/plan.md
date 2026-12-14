# Plan de programas académicos

## Componentes

- `ProgramsController`, `ProgramsService`, `ProgramsModule`.
- `ProgramDao` (abstracta) y `PrismaProgramDao` sobre la tabla `programs`.
- `ProgramBeneficiaryDao` (abstracta) y `PrismaProgramBeneficiaryDao`, que cuenta en `<schema_name>.beneficiaries` de cada IES.
- `ProgramMapper` (entidad → `ProgramResponseDto`).
- Esquemas `create-program`, `update-program`, `update-program-status`, `program-query` y `program-response`.
- `PrismaTransactionRunner` y `AuditLogWriter` con transacción: el cambio y su registro en `audit_logs` se confirman o se deshacen juntos.

## Pasos

1. Esquemas Zod y enum `ProgramSchedule` en `common/enums`.
2. DAO Prisma con búsqueda por clave (IES, nombre, jornada) y paginación.
3. Conteo de beneficiarios por esquema de IES.
4. Servicio con alcance, unicidad, cambio de estado y bitácora en la transacción.
5. Controlador documentado (`/kpis` antes de `/:id`).
6. Pruebas unitarias y e2e.
