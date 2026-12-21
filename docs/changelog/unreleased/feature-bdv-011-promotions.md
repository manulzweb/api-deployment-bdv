# feature/bdv-011-promotions

- Implementa el módulo backend de promoción estudiantil (`PromotionsModule`) con evaluación automática de reglas por periodo/IES cerrado (`PromotionEventsListener` + `POST /promotion-evaluations`), clasificación (`ELIGIBLE`, `NOT_ELIGIBLE`, `REQUIRES_DECISION`), ajuste manual auditado, flujo de excepciones con aprobación exclusiva de `ADMIN` y ejecución individual o masiva (`POST /promotions/execute`).
- Actualiza `beneficiaries.current_semester`, transiciona a `GRADUATED` al completar el último semestre del programa y genera la ficha del siguiente periodo `OPEN` cuando aplica sin duplicar fichas existentes.
- Añade las tablas por esquema IES `promotion_evaluations` y `promotion_exceptions`, la integración transaccional con el motor de riesgo mediante `PromotionRiskEvaluator`, pruebas unitarias/E2E y la suite de integración PostgreSQL.
