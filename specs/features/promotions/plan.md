# Plan técnico de implementación — Promoción estudiantil (BDV-011)

## Arquitectura en módulos

1. **Capa compartida (`src/common/`):**
   - Enums `PromotionResult`, `PromotionClassification` y `PromotionExceptionStatus` en `src/common/enums/index.ts`.
   - Puerto `PromotionRiskEvaluator` en `src/common/ports/promotion-risk-evaluator.ts`. El módulo de promociones lo conecta con `RiskEngine.recalculate` dentro de la transacción que registra el resultado.
   - Helper de fecha calendario en hora de Colombia (`todayColombiaCalendarDate`) en `src/common/utils/local-calendar-date.ts`.
   - Ampliación de `AuditedAction` en `src/common/ports/audit-logger.ts` con `'PROMOTION'`.
2. **Colaboración entre módulos existentes:**
   - `AcademicPeriodsModule`: eventos `academic-period.closed` y `period-ies.closed` + consulta `PeriodIesService.isClosedForIes`.
   - `GradingModelsModule`: consulta `findGlobalPromotionRules`.
   - `SelfReportsModule`: exportación de `SelfReportCompletionService` y método `findSubmittedBeneficiaryIdsForPeriod`.
   - `BeneficiariesModule`: métodos transaccionales `BeneficiaryPromotionService.advanceSemester` y `BeneficiaryPromotionService.graduate`.
   - `AcademicTrackingModule`: método idempotente `createForPromotion` sobre `TrackingRecordsService` (soporte opcional de transacción activa y modelo asignado).
3. **Módulo `PromotionsModule` (`src/modules/promotions/`):**
   - Reglas puras determinísticas (`rules/promotion-evaluator.rules.ts`).
   - Contratos `PromotionEvaluationDao`, `PromotionExceptionDao` y `PromotionDao`, mapeadores de fila (`dao/promotion-row.ts`) e implementaciones Prisma multi-tenant (`dao/prisma-promotion*.dao.ts`) con bloqueo `FOR UPDATE`, consultas `UNION ALL` seguras sobre esquemas IES existentes y lectura de `public.v_promotions`.
   - Esquemas Zod `z.strictObject` (`schemas/`), DTOs de solo tipos (`dto/`), mapeadores puros (`mapper/`), servicios (`PromotionContextService`, `PromotionEvaluationsService`, `PromotionExceptionsService`, `PromotionExecutionService`), listener de eventos (`PromotionEventsListener`) y controlador (`PromotionsController`).
4. **Esquema y migración (`prisma/tenant/`):**
   - Modelos `PromotionEvaluation` y `PromotionException` con enums `PromotionClassification` y `PromotionExceptionStatus` más migración SQL con llaves foráneas a `public` y restricciones `CHECK`.
