# Plan de implementación de Beca de tu Vida

Sigue la secuencia de la sección 14.5 del diseño funcional.

## Fase 1: Base del proyecto ✅

- NestJS, TypeScript, Zod y Swagger.
- Variables de entorno, Docker y CI (calidad, pruebas, Trivy, SonarCloud).
- Estructura `src/modules/` y `scripts/check-structure.sh`.

## Fase 2: Seguridad y bitácora ✅

- better-auth, JWT EdDSA, roles y permisos.
- Recuperación de contraseña.
- Bitácora de solo inserción e interceptor de auditoría.

## Fase 3: IES y periodos 🟡

- Módulos de IES y periodos con repositorios en memoria.
- Pendiente: tablas Prisma y repositorios Prisma.
- Pendiente: conectar `AuditLogger` a la bitácora.

## Fase 4: Estudiantes 🟡

- Contratos y validación de beneficiarios.
- Pendiente: persistencia, carga masiva y reglas de estado.

## Fase 5: Modelo de calificación ⬜

- Configurador M1-M4, versionado y herencia.
- Evento `grading-model.published` hacia IES.

## Fase 6: Seguimiento ⬜

- Ficha dinámica, cálculo, consolidado y exportación.
- Cierre de periodo y promoción de semestre.

## Fase 7: Autorreportes y plan de condonación ⬜

## Fase 8: Riesgo, dashboards y reportes ⬜

## Fase 9: Verificación final

- Pruebas unitarias, e2e e integración.
- Revisión de los criterios de aceptación del MVP (sección 14.4).
- Resolver las discrepancias de `decisions/spec-discrepancies.md`.
