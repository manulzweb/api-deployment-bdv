# Tareas de autorreportes del estudiante (HU-14)

Leyenda: [x] hecha y verificada; [~] parcial o provisional; [ ] pendiente o bloqueada.

- [ ] SR-T001: Criterios de aceptación aprobados de la PBI 2051 (pendiente de producto).
- [~] SR-T002: Contrato de la API (propuesto, sin aprobar).
- [x] SR-T003: Entidades del dominio y tipos.
- [x] SR-T004: DAO abstractos (`SelfReportDao`, `SelfReportFormDao`).
- [x] SR-T005: `SelfReportMapper` y su prueba.
- [x] SR-T006: Esquemas Zod de entrada, consulta, respuesta y error.
- [x] SR-T007: Identidad del estudiante desde la sesión y alcance con `ScopeService`.
- [x] SR-T008: Ventana abierta con fechas de Colombia (límites probados).
- [~] SR-T009: Validación de respuestas (sobre el formato de preguntas propuesto).
- [~] SR-T010: Versión del formulario (provisional: una sola activa).
- [~] SR-T011: Orquestación del envío (probada con dobles; en producción responde `501`).
- [~] SR-T012: Prevención de duplicados (servicio probado; índice único real sin verificar).
- [ ] SR-T013: Fórmula de la tendencia (bloqueada: sin fórmula aprobada).
- [ ] SR-T014: Comparación con la ventana anterior (bloqueada: sin regla).
- [~] SR-T015: Consultas con filtros y paginación (servicio probado; consulta global sin implementar).
- [~] SR-T016: Lectura de formularios con Prisma (escrita y probada en PostgreSQL; fuera del árbol por `check-structure`).
- [ ] SR-T017: Persistencia de `self_reports` por IES (bloqueada: cliente de tenant).
- [ ] SR-T018: Búsqueda del beneficiario y elegibilidad (bloqueada: HU-06; regla provisional `ACTIVE`).
- [~] SR-T019: Evento `self-report.submitted` para riesgo y alertas (publicado; `EventPublisher` sin suscriptores).
- [~] SR-T020: Bitácora sin respuestas ni tendencia (`AuditLogger` sigue siendo Noop).
- [ ] SR-T021: Exportación (fuera de la historia, por confirmar).
- [ ] SR-T022: Recordatorios (fuera de la historia, por confirmar).
- [x] SR-T023: Pruebas unitarias y e2e.
- [ ] SR-T024: Registrar el módulo y publicar las rutas tras la aprobación; regenerar OpenAPI.
- [~] SR-T025: Privacidad de las respuestas (provisional, cerrada por defecto: solo el estudiante).
- [x] SR-T026: Aislamiento del estudiante por beneficiario e IES.
- [x] SR-T027: Resultado previo visible aunque cambie el estado; formulario con las mismas reglas que el envío.
