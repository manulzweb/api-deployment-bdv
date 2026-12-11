# HU-05: Gestión de Periodos Académicos y Ventanas Operativas

## Alcance implementado

Alineado con `EP-BE-04` (`HU-BE-04.1` a `HU-BE-04.4`) del Backlog de Backend y el Flujo `F2` + secciones `10`, `11` y `12` del Diseño Funcional v1.0.

### Endpoints expuestos (`src/academic-periods/academic-periods.controller.ts`)

- `POST /api/periodos`: Crea periodo en estado inicial `PROGRAMADO` validando unicidad de `codigo` (`409 Conflict`) y coherencia cronológica (`fechaInicio < fechaFin`, `fechaInicio < fechaCierre <= fechaFin` y ventanas de cortes/autorreportes contenidas dentro del periodo).
- `GET /api/periodos`: Lista periodos académicos con filtros opcionales (`estado`, `search`).
- `GET /api/periodos/:id`: Consulta detalle de un periodo (`404 Not Found` si no existe).
- `PATCH /api/periodos/:id`: Actualiza datos del periodo revalidando coherencia cronológica; bloquea la edición de fechas estructurales si el periodo está en estado `CERRADO` (`409 Conflict`).
- `POST /api/periodos/:id/abrir`: Cambia de `PROGRAMADO` a `ABIERTO` (solo `ADMIN`), registra en bitácora y emite el evento interno `academic-period.opened`.
- `POST /api/periodos/:periodoId/ies/:iesId/ampliar-plazo`: Solo `ADMIN`; exige `nuevaFechaLimite` estrictamente posterior al límite vigente y `motivo` obligatorio; crea o actualiza `periodos_ies_config` y registra en bitácora.
- `POST /api/periodos/:id/cerrar`: Cierre global de un periodo `ABIERTO` a `CERRADO` con registro en bitácora.
- `POST /api/periodos/:periodoId/ies/:iesId/cerrar`: Cierre puntual para una IES en `periodos_ies_config` (`ADMIN` o `OPERADOR_IES` de su propia `iesId`) con registro en bitácora.
- `POST /api/periodos/:id/reabrir`: Solo `ADMIN` con `motivo` obligatorio; reabre un periodo `CERRADO` a `ABIERTO` y registra en bitácora.
- **Método exportado `AcademicPeriodsService.canWriteGrades(periodoId, iesId, referenceDate?)`:** Valida si el periodo está `ABIERTO`, si la IES no cerró puntualmente y si la fecha está dentro del plazo efectivo (considerando `periodos_ies_config.fechaLimiteExtendida`).
- **Swagger:** Configurado en `/api/docs` con soporte Bearer Auth (`src/main.ts`) y DTOs decorados (`src/academic-periods/dto/*`).

## Pendiente por conectar cuando existan los módulos transversales

1. **`schema.prisma` + `DatabaseModule`:** Reemplazar `InMemoryPeriodosRepository`, `InMemoryPeriodosIesConfigRepository` y `NoopPeriodTransactionRunner` por Prisma sobre `periodos`, `periodos_ies_config` y `prisma.$transaction`.
2. **Bitácora (`AuditService`):** Conectar `PERIODOS_AUDIT_LOGGER` a `AuditService`.
3. **Verificación de IES (`IesService`):** Conectar `PERIODOS_IES_EXISTENCE_CHECKER` al repositorio real de `ies`.
4. **Bus de eventos (`@nestjs/event-emitter`):** Conectar `PERIODOS_EVENT_EMITTER` para publicar `academic-period.opened` al módulo de estudiantes/fichas.
5. **Better Auth + Guards (`RolesGuard`, `IesScopeGuard`) y DTO schemas:** Añadir decorators/guards cuando se entreguen `hu-23`, `hu-21` y la librería de validación.
6. **Clarificación funcional pendiente (`HU-BE-04.4` vs Sec. 11):** Confirmar si `OPERADOR_IES` puede cerrar directamente su IES en `POST /api/periodos/:periodoId/ies/:iesId/cerrar` o si debe pasar por un estado de solicitud previa aprobado por `ADMIN`.
