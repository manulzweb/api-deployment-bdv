# Plan de periodos académicos

## Componentes

- `AcademicPeriodsController`.
- `AcademicPeriodsService` (alta, consultas, edición).
- `PeriodLifecycleService` (abrir, cerrar, reabrir con una transición auditada).
- `PeriodIesService` (ampliación, cierre por IES, `canWriteGrades`).
- `rules/period-calendar.ts` y `rules/effective-deadline.ts`.
- Repositorios de periodos y de configuración por IES.
- `PeriodMapper` (periodo y configuración por IES → DTO de respuesta).

## Pasos

1. Esquemas Zod y reglas de calendario puras.
2. Repositorios en memoria.
3. Servicios separados por responsabilidad.
4. Eventos y auditoría por puertos de `common/`.
5. Controlador documentado.
6. Pruebas unitarias y e2e.
7. Tablas `academic_periods` y `period_ies_configs` (pendiente).
