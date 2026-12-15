# Tareas de autorreportes del estudiante (HU-14)

Leyenda: [x] hecha y verificada; [~] parcial o provisional; [ ] pendiente o bloqueada.

- [ ] SR-T001: Criterios de aceptación aprobados de la PBI 2051 (pendiente de producto).
- [~] SR-T002: Contrato de la API (propuesto, sin aprobar; dos rutas chocan con la regla REST de AGENTS.md).
- [x] SR-T003: Entidades del dominio y tipos.
- [x] SR-T004: DAO abstractos (`SelfReportDao`, `SelfReportFormDao`).
- [x] SR-T005: `SelfReportMapper` y su prueba.
- [x] SR-T006: Esquemas Zod de entrada, consulta y respuesta (la lista usa `pageResponseSchema`).
- [x] SR-T007: Identidad del estudiante desde la sesión y alcance con `ScopeService`.
- [x] SR-T008: Ventana abierta con fechas de Colombia (límites probados; todas las páginas de periodos `OPEN`).
- [~] SR-T009: Validación de respuestas (sobre el formato de preguntas propuesto, sin aprobar).
- [~] SR-T010: Versión del formulario (provisional: una sola activa; un formato desconocido responde `409`).
- [~] SR-T011: Orquestación del envío (probada con PostgreSQL; en producción responde `501` hasta tener la fórmula de tendencia).
- [x] SR-T012: Prevención de duplicados con el índice único (probada con envíos concurrentes en PostgreSQL).
- [ ] SR-T013: Fórmula de la tendencia (bloqueada: sin fórmula aprobada).
- [ ] SR-T014: Comparación con la ventana anterior (bloqueada: sin regla; el historial ya se consulta por beneficiario).
- [x] SR-T015: Consultas con filtros y paginación, globales y por IES (probadas con PostgreSQL).
- [x] SR-T016: Lectura de formularios con Prisma (`PrismaSelfReportFormDao`).
- [x] SR-T017: Persistencia de `self_reports` por IES (`PrismaSelfReportDao`).
- [~] SR-T018: Búsqueda del beneficiario con HU-06 (hecha); elegibilidad provisional (`ACTIVE`).
- [~] SR-T019: Evento `self-report.submitted` tras el commit (publicado en el bus en memoria; sin consumidores ni entrega garantizada).
- [x] SR-T020: Bitácora persistente en la misma transacción, sin respuestas ni tendencia y con el beneficiario.
- [ ] SR-T021: Exportación (fuera de la historia, por confirmar).
- [ ] SR-T022: Recordatorios (fuera de la historia, por confirmar).
- [x] SR-T023: Pruebas unitarias, e2e y de integración con PostgreSQL.
- [ ] SR-T024: Registrar el módulo y publicar las rutas tras la aprobación; regenerar OpenAPI.
- [~] SR-T025: Privacidad de las respuestas (provisional, cerrada por defecto: solo el estudiante).
- [x] SR-T026: Aislamiento del estudiante por beneficiario e IES.
- [x] SR-T027: Resultado previo visible aunque cambie el estado; formulario con las mismas reglas que el envío.
- [~] SR-T028: Respuestas guardadas en otro formato (`500` genérico; los datos simulados de `02-tenant.sql` usan otro formato).
