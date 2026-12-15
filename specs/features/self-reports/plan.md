# Plan de autorreportes del estudiante (HU-14)

## Componentes

- `SelfReportsController` (rutas propuestas, sin registrar en el módulo).
- `SelfReportContextService`: identidad del estudiante, ventana abierta, formulario aplicable y beneficiario.
- `SelfReportsService`: disponibilidad, formulario y envío (transacción por IES, bitácora y evento).
- `SelfReportQueryService`: lista y detalle con `ScopeService`.
- Reglas puras: `self-report-window.ts`, `form-selection.ts`, `self-report-answers.ts`, `self-report-eligibility.ts`, `student-identity.ts`, `answer-visibility.ts`.
- DAO: `PrismaSelfReportFormDao` (`public.self_report_forms`) y `PrismaSelfReportDao` (`self_reports` de cada IES y vistas `public.v_self_reports` y `public.v_beneficiaries`).
- Puertos: `SelfReportBeneficiaryLookup` → `BeneficiariesServiceLookup` (HU-06) y `SelfReportTrendCalculator` → `PendingSelfReportTrendCalculator` (`501`).
- `SelfReportMapper`.

## Pasos

1. Tipos, esquemas Zod y mapper. ✅
2. Reglas de ventana, formulario, respuestas y elegibilidad. ✅ (elegibilidad, ventanas y selección de formulario provisionales)
3. Servicios con dobles de prueba. ✅
4. Controlador propuesto y e2e con autenticación real. ✅
5. DAO Prisma de formularios. ✅ (probado contra PostgreSQL)
6. DAO Prisma de `self_reports` por IES y consulta global. ✅ (probado contra PostgreSQL)
7. Búsqueda del beneficiario con el servicio público de HU-06. ✅ (exporta `BeneficiariesService`, cambio aprobado)
8. Transacción por IES y bitácora persistente. ✅
9. Fórmula de tendencia y comparación con la ventana anterior. ⛔ Bloqueado: decisión del Product Owner.
10. Aprobación del contrato y de los nombres de ruta, registro del módulo y OpenAPI. ⛔ Bloqueado: aprobación del equipo.
