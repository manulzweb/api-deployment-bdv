# Tareas de autorreportes del estudiante (HU-14)

Leyenda: [x] hecha y verificada; [~] parcial o provisional; [ ] pendiente o bloqueada.

- [ ] SR-T001: Criterios de aceptación aprobados de la PBI 2051 (pendiente de producto).
- [x] SR-T002: Contrato de la API conforme a AGENTS.md §5 (rutas de recursos, `{ data, meta }`, `201` + `Location`).
- [x] SR-T003: Entidades del dominio y tipos.
- [x] SR-T004: DAO abstractos (`SelfReportQuestionDao`, `SelfReportFormDao`, `SelfReportDao`).
- [x] SR-T005: Mappers y sus pruebas.
- [x] SR-T006: Esquemas Zod de entrada, consulta y respuesta.
- [x] SR-T007: Identidad del estudiante desde la sesión y alcance con `ScopeService`.
- [x] SR-T008: Ventana abierta con fechas de Colombia.
- [x] SR-T009: Validación de respuestas (pertenencia, tipo, condición y obligatoriedad).
- [x] SR-T010: Versiones del formulario con historial (`self_report_forms`).
- [x] SR-T011: Orquestación del envío con respuestas en filas (probada con PostgreSQL).
- [x] SR-T012: Prevención de duplicados con el índice único (probada con concurrencia).
- [~] SR-T013: Calculador de tendencia real y configurable (hecho); escala oficial pendiente de aprobación.
- [ ] SR-T014: Comparación con la ventana anterior (sin regla).
- [x] SR-T015: Consultas con filtros y paginación, globales y por IES.
- [x] SR-T016: Banco de 26 preguntas y opciones por migración.
- [x] SR-T017: Persistencia de `self_reports` y `self_report_answers` por IES.
- [~] SR-T018: Búsqueda del beneficiario con HU-06 (hecha); elegibilidad provisional (`ACTIVE`).
- [~] SR-T019: Evento `self-report.submitted` tras el commit (sin consumidores ni entrega garantizada).
- [x] SR-T020: Bitácora de envíos, configuración y exportaciones.
- [x] SR-T021: Exportación XLSX resumida y detallada.
- [ ] SR-T022: Recordatorios (fuera de la historia).
- [x] SR-T023: Pruebas unitarias, e2e, integración y verificación manual.
- [x] SR-T024: Módulo registrado en `AppModule`; OpenAPI regenerado.
- [~] SR-T025: Privacidad de las respuestas (provisional: `ADMIN` y estudiante dueño).
- [x] SR-T026: Aislamiento del estudiante por beneficiario e IES.
- [x] SR-T027: Configuración del cuestionario por el administrador (`self-report:configure`).
- [x] SR-T028: Reportes antiguos (JSON) legibles y marcados con `legacyAnswers`.
- [x] SR-T029: Seeds de demostración idempotentes (escala, versión y respuestas sintéticas).
- [x] SR-T030: Versiones inmutables: copia de preguntas, opciones y puntajes en cada versión (probada con PostgreSQL).
- [x] SR-T031: Detalle del estudiante sin puntajes ni bandas (`canSeeScores`).
- [ ] SR-T032: Condición de Q16 respecto de Q15 (pendiente de definición del Product Owner).
- [x] SR-T033: Exportación `DETAILED` por versión: cada respuesta se lee con la versión respondida y una pregunta que cambió tiene una columna por variante.
- [x] SR-T034: Puntajes y bandas configurables por el administrador al publicar una versión (`scoring`).
