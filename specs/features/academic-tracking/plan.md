# Plan del motor de seguimiento académico

## Componentes

- `AcademicTrackingController` (`controllers/academic-tracking.controller.ts`): rutas REST bajo `/api/v1`, validación Zod y documentación Swagger.
- `TrackingRecordsService` (`services/tracking-records.service.ts`): orquestación de creación dinámica, registro y corrección de cortes, métricas, inglés condicional y máquina de estados.
- `TrackingConsolidatedService` (`services/tracking-consolidated.service.ts`): consulta paginada y filtrada sobre el consolidado con alcance por usuario (`ScopeService`).
- `TrackingEventsListener` (`listeners/tracking-events.listener.ts`): suscriptor a `academic-period.opened` vía `EventSubscriber` para generar fichas en lote (`skipDuplicates: true`).
- `GradeCalculator` / `PureGradeCalculator` (`ports/grade-calculator.ts`): cálculo puro de `estimatedGrade`, `finalGrade`, `normalizedGrade` y `academicStatus`.
- `RiskEvaluator` / `PendingRiskEvaluator` (`ports/risk-evaluator.ts`): puerto abstracto para enlazar el motor de riesgo en Fase 8.
- `TrackingRecordDao` / `PrismaTrackingRecordDao` y `EffectiveGradingModelDao` / `PrismaEffectiveGradingModelDao` (`dao/`): persistencia por esquema de IES (`TenantPrismaService` / `TenantTransactionRunner`) y consultas sobre `public.v_*`.
- `TrackingRecordMapper` (`mapper/tracking-record.mapper.ts`) y reglas puras (`rules/tracking-validation.rules.ts`).

## Pasos

1. Enums en `src/common/enums/index.ts`, tipos de dominio y puertos.
2. Reglas puras de validación y motor de cálculo de notas.
3. Esquemas Zod (`z.strictObject`), DTO (`z.infer`) y mapper.
4. DAO Prisma por esquema de IES y resolución del modelo vigente.
5. Servicios, listener de eventos, controlador y registro en `AppModule` / Swagger.
6. Pruebas unitarias, e2e y de integración con PostgreSQL (Testcontainers).
