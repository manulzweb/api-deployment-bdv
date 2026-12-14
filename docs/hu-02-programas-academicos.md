# HU-02: Administración de programas académicos

Alineado con el flujo `F1` (paso 1), el modelo de datos (sección 10) y la matriz de permisos (sección 11) del Diseño Funcional v1.0.

## Endpoints (`src/modules/programs/programs.controller.ts`)

Todas las rutas exigen sesión (`401` sin token).

| Método y ruta                       | Permiso                 | Comportamiento                                                                                                                                 |
| ----------------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/programs`              | cualquier usuario       | Paginado. Filtros `iesId`, `schedule`, `active` (`true`/`false`) y `search` (nombre). Incluye la IES y `beneficiaryCount`.                     |
| `GET /api/v1/programs/kpis`         | cualquier usuario       | `total`, `active`, `inactive` y `linkedBeneficiaries`. Filtro `iesId`.                                                                         |
| `GET /api/v1/programs/:id`          | cualquier usuario       | `404` si no existe o es de otra IES.                                                                                                           |
| `POST /api/v1/programs`             | `ies:configure` (ADMIN) | Crea el programa activo. `404` si la IES no existe; `409` si la IES ya tiene un programa con ese nombre (sin distinguir mayúsculas) y jornada. |
| `PATCH /api/v1/programs/:id`        | `ies:configure` (ADMIN) | Cambia nombre, duración o jornada; `reason` queda en la bitácora. La IES no se puede cambiar.                                                  |
| `PATCH /api/v1/programs/:id/status` | `ies:configure` (ADMIN) | `{ "active": false }` desactiva y `true` reactiva; `reason` opcional. `409` si ya tiene ese estado.                                            |

Alcance: el ADMIN y el SUPERVISOR ven todas las IES; un IES_OPERATOR solo la suya (filtrar otra IES devuelve una lista vacía); un STUDENT recibe una lista vacía y totales en cero.

El selector en cascada de programas usa `GET /api/v1/programs?iesId=<id>&active=true`.

## Reglas

- Campos del diseño funcional: nombre, duración en semestres (1 a 20) y jornada (`DAY`, `NIGHT`, `MIXED`, `VIRTUAL`).
- Los programas no se borran: sus beneficiarios, notas y ajustes de modelo los siguen referenciando. Se desactivan con `PATCH /:id/status`.
- Alta, edición y cambio de estado escriben en `audit_logs` (`CREATE`, `UPDATE`, `STATUS_CHANGE`, entidad `program`) en la misma transacción que el cambio, con el valor anterior y el nuevo.

## Estructura

- `dao/`: `ProgramDao` (tabla `programs`) y `ProgramBeneficiaryDao`, que cuenta los beneficiarios en el esquema de cada IES (`<schema_name>.beneficiaries`). Una IES sin esquema migrado cuenta cero.
- `schemas/` y `dto/`: validación Zod y tipos inferidos.
- `mapper/`: `ProgramMapper`, entidad → DTO de respuesta.

## Pendiente

- Mientras el módulo IES guarde en memoria (IES-T009), solo se pueden crear programas en las IES que existen en la tabla `ies` (por ejemplo, las del seed).
