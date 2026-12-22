# Plan de implementación de Beca de tu Vida

Sigue la secuencia de la sección 14.5 del diseño funcional.

## Fase 1: Base del proyecto ✅

- NestJS, TypeScript, Zod y Swagger.
- Variables de entorno, Docker y CI (calidad, pruebas, Trivy, SonarQube).
- Estructura `src/modules/` y `scripts/check-structure.sh`.

## Fase 2: Seguridad y bitácora ✅

- better-auth, JWT EdDSA, roles y permisos.
- Recuperación de contraseña.
- Bitácora de solo inserción e interceptor de auditoría.

## Fase 3: IES y periodos 🟡

- Módulos de IES y periodos con DAO Prisma.
- Pendiente: tablas Prisma y DAO Prisma.
- `AuditLogger` conectado a la bitácora.

## Fase 4: Estudiantes 🟡

- Contratos y validación de beneficiarios.
- Persistencia por IES y carga masiva hechas. Pendiente: riesgo inicial y efectos de los cambios de estado.

## Fase 5: Modelo de calificación 🟡

- Configurador M1-M4 en PostgreSQL: plantillas, borradores, publicación y asignación a IES (HU-03).
- La primera asignación activa la IES; evento `grading-model.assigned`.
- Pendiente: nueva versión y herencia (BDV-004) y cálculo (BDV-009).

## Fase 6: Seguimiento y promoción ✅

- Ficha dinámica, cortes, métricas, cálculo de notas (`GradeCalculator` M1–M4 y promedio), máquina de estados, inglés extracurricular obligatorio al cerrar, generación al abrir periodo y consolidado paginado en PostgreSQL (`academic-tracking`).
- Promoción estudiantil (`promotions`): evaluación automática al cerrar periodo/IES, clasificación por reglas, ajuste manual auditado, excepciones aprobadas por `ADMIN`, graduación en último semestre y generación condicional de ficha siguiente periodo.

## Fase 7: Autorreportes y plan de condonación ⬜

## Fase 8: Riesgo, dashboards y reportes ⬜

## Fase 9: Verificación final

- Pruebas unitarias, e2e e integración.
- Revisión de los criterios de aceptación del MVP (sección 14.4).
- Resolver las discrepancias de `decisions/spec-discrepancies.md`.
