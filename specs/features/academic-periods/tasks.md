# Tareas de periodos académicos

- [x] PER-T001: Esquemas Zod de entrada y respuesta.
- [x] PER-T002: Reglas de calendario y plazo efectivo.
- [x] PER-T003: DAO Prisma, y en memoria para las pruebas.
- [x] PER-T004: Alta, consulta y edición.
- [x] PER-T005: Transiciones auditadas (abrir, cerrar, reabrir).
- [x] PER-T006: Ampliación de plazo por IES.
- [x] PER-T007: Cierre por IES.
- [x] PER-T008: `canWriteGrades`.
- [x] PER-T009: Dividir el servicio original de 747 líneas en tres.
- [x] PER-T010: Rutas y campos en inglés.
- [x] PER-T011: Pruebas unitarias y e2e.
- [x] PER-T015: `PeriodMapper` y su prueba.
- [x] PER-T012: Tablas y DAO Prisma.
- [x] PER-T016: Correo a los operadores con los plazos al abrir el periodo (alertas en tablero pendientes).
- [x] PER-T013: Generar fichas al abrir el periodo. Ya existía: `TrackingEventsListener` (HU-08) escucha `academic-period.opened`, crea en segundo plano las fichas de los beneficiarios `ACTIVE` de cada IES con modelo vigente y es idempotente, con bitácora (probado en `tracking-events.listener.spec.ts` y `academic-tracking.integration-spec.ts`). El alta con el periodo ya abierto la cubre BEN-T012.
- [x] PER-T014: El operador solicita el cierre y el ADMIN lo aprueba o lo rechaza.
- [x] PER-T017: La aprobación del cierre por IES bloquea el periodo y se serializa con las escrituras de bienestar (HU-12, D-9).
