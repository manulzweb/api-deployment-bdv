# Plan de autorreportes del estudiante (HU-14)

## Componentes

- `SelfReportsController` (rutas propuestas, sin registrar en el módulo).
- `SelfReportContextService`: identidad del estudiante, ventana abierta, formulario aplicable y beneficiario.
- `SelfReportsService`: disponibilidad, formulario y envío (transacción, bitácora y evento).
- `SelfReportQueryService`: lista y detalle con `ScopeService`.
- Reglas puras: `self-report-window.ts`, `form-selection.ts`, `self-report-answers.ts`, `self-report-eligibility.ts`.
- DAO abstractos `SelfReportDao` y `SelfReportFormDao`; puertos `SelfReportBeneficiaryLookup` y `SelfReportTrendCalculator`. Todos enlazados hoy a adaptadores pendientes que responden `501`.
- `SelfReportMapper`.

## Pasos

1. Tipos, esquemas Zod y mapper. ✅
2. Reglas de ventana, formulario, respuestas y elegibilidad. ✅ (elegibilidad y selección de formulario provisionales)
3. Servicios con dobles de prueba. ✅
4. Controlador propuesto y e2e con autenticación real. ✅
5. DAO Prisma de formularios: escrito y probado contra PostgreSQL, fuera del árbol hasta que `check-structure` permita `PrismaService` en los DAO (rama `feature/prisma-persistence-ies-periods`).
6. DAO Prisma de `self_reports` por IES y consulta global (pendiente: cliente de tenant).
7. Búsqueda del beneficiario (pendiente: HU-06).
8. Fórmula de tendencia y comparación con la ventana anterior (pendiente: decisión funcional).
9. Aprobación de rutas, registro del módulo y OpenAPI.
