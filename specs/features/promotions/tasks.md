# Lista de tareas — Promoción estudiantil (BDV-011)

- [x] Agregar modelos `PromotionEvaluation` y `PromotionException` + migración por IES con FKs y restricciones `CHECK`.
- [x] Incorporar enums de promoción, puerto `PromotionRiskEvaluator`, acción de auditoría `PROMOTION` y helper de fecha Colombia.
- [x] Exponer eventos de cierre en periodos, reglas globales en modelos, entrega de autorreportes, avance/graduación en beneficiarios y apertura de ficha en seguimiento.
- [x] Implementar reglas puras de evaluación, clasificación, excepciones y resolución de semestre/graduación con `Prisma.Decimal`.
- [x] Implementar `PromotionDao` y `PrismaPromotionDao` (evaluaciones, excepciones, `v_promotions`, `FOR UPDATE`).
- [x] Implementar servicios de evaluación, excepciones (`ADMIN`), ejecución, `PromotionEventsListener` y `PromotionsController` con OpenAPI completo.
- [x] Cubrir con pruebas unitarias, pruebas E2E con `TestApi` y suite de integración PostgreSQL.
