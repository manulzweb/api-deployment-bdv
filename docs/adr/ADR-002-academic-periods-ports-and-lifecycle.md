# ADR-002: Puertos desacoplados, ventanas estructuradas y ciclo de vida en Periodos Académicos (HU-05)

- **Estado:** Aceptada; el punto 1 queda sustituido por ADR-003
- **Fecha:** 2026-12-10
- **Contexto:** `feat/hu-05-gestion-de-periodos` se desarrolla antes de contar con `schema.prisma` (Backend 1), la librería de schemas de validación, Better Auth/Guards (`hu-23`/`hu-21`), `AuditService` (`hu-22`) y `@nestjs/event-emitter`. Además, el Backlog (`HU-BE-04.1`) menciona ventanas de carga de cortes y autorreportes mientras el Diseño Funcional (Sec. 10) solo esboza `ventana_cortes`.
- **Decisión:**
  1. Desacoplar persistencia, transacciones, auditoría, emisión de eventos y existencia de IES mediante puertos en `src/academic-periods/academic-periods.ports.ts` con adaptadores en memoria / no-op.
  2. Modelar `ventanasCargaCortes` y `ventanasAutorreportes` como arreglos tipados de `{ nombre?, corteOrden?, fechaInicio, fechaFin }` validando que cada ventana esté contenida en `[fechaInicio, fechaFin]` del periodo.
  3. Bloquear cambios directos de `estado` en `PATCH /api/periodos/:id` para garantizar que todas las transiciones (`PROGRAMADO` -> `ABIERTO` -> `CERRADO` -> `ABIERTO`) pasen por `/abrir`, `/cerrar` y `/reabrir` con auditoría y emisión de eventos.
- **Consecuencias:**
  - Toda la lógica de negocio (incluyendo `canWriteGrades(periodoId, iesId)`) y contratos Swagger quedan probados sin depender de Prisma ni bloquear la definición de esquemas de Backend 1.
  - Si `schema.prisma` representa las ventanas en JSON o en tabla hija, bastará adaptar el mapper dentro del futuro `PrismaPeriodosRepository`.
