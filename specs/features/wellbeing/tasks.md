# Tareas de bienestar y proyecto de vida (HU-12)

Leyenda: [x] hecha y verificada; [~] parcial o provisional; [ ] pendiente o bloqueada.

- [x] WB-T001: Auditoría de la infraestructura existente (tabla, trigger, ficha, periodos, alcance, bitácora, eventos, permisos).
- [x] WB-T002: Migración tenant incremental `20261218120000_wellbeing_scale` (escala, responsables, CHECK).
- [x] WB-T003: Catálogo de cuatro indicadores del diseño y escalas `LEVEL` y `NUMERIC`.
- [~] WB-T004: Seis aspectos frente a cuatro indicadores (provisional: cuatro; D-1).
- [x] WB-T005: Esquemas Zod estrictos de registro, corrección e historial.
- [x] WB-T006: DAO abstracto e implementación Prisma; DAO en memoria para pruebas.
- [x] WB-T007: Registro con bloqueo de la ficha, estado editable y periodo no cerrado.
- [x] WB-T008: Corrección con valor anterior real en la bitácora y motivo opcional.
- [x] WB-T009: Consulta por ficha, por indicador e historial con filtros y paginación.
- [x] WB-T010: Permisos `wellbeing:view` y `wellbeing:record` en la matriz de roles.
- [x] WB-T011: Acceso del supervisor a valores u observaciones (D-4 aplicada: sin valores ni observaciones; ve nivel, puntaje por dimensión y alertas en `risk-explanations` y no recibe `observations` ni `recommendations` del seguimiento).
- [x] WB-T012: Bitácora sin observaciones, en la misma transacción.
- [~] WB-T013: Evento `wellbeing.indicator.changed` tras el commit (hecho); sin consumidor ni entrega garantizada.
- [ ] WB-T014: Integración real con el motor de riesgo (bloqueada por BDV-010).
- [ ] WB-T015: Configuración de la escala por plataforma, IES o programa (pendiente de producto; D-3).
- [x] WB-T016: Varias evaluaciones por periodo (D-2).
- [x] WB-T017: Filas anteriores a HU-12 conservadas, legibles y no corregibles.
- [x] WB-T018: Seed de desarrollo con el catálogo nuevo.
- [x] WB-T019: Pruebas unitarias, e2e con autenticación real e integración con PostgreSQL y concurrencia.
- [x] WB-T020: Pruebas de mutación de bloqueo, observaciones, filas sin escala y permisos.
- [x] WB-T021: Módulo registrado en `AppModule`; OpenAPI regenerado.
- [~] WB-T022: Contrato de integración para el frontend (`frontend-contract.md`) escrito; falta que el frontend lo revise.
- [x] WB-T023: Serialización con el cierre global y con el institucional, también cuando la IES no tenía configuración (D-9, bloqueo del periodo en `approveClosure`).
- [x] WB-T024: Página y total del mismo snapshot (probado con una inserción concurrente).
- [~] WB-T025: Motivo de corrección como código (hecho); lista pendiente de producto (D-8).
- [x] WB-T026: Guía para el consumidor del evento sobre orden y entrega.
