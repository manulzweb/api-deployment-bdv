# Documentación técnica

Punto de entrada de `docs/`. Las historias, requisitos y tareas viven en [`specs/`](../specs/constitution.md); las reglas para personas y agentes, en [`ai/AGENTS.md`](../ai/AGENTS.md). El contrato de la API es [`openapi.json`](openapi.json), generado desde el código.

## Producto y negocio

- [Diseño funcional v1.0](diseno-funcional/diseno-funcional-v1.0.md) (también en PDF).
- [Visión general](business/overview.md), [actores](business/actors.md), [reglas de negocio](business/business-rules.md) y [glosario](business/glossary.md).
- Resumen por dominio: [becarios](business/domains/beneficiaries.md), [seguimiento académico](business/domains/academic-tracking.md), [modelos y promoción](business/domains/grading-promotion.md), [condonación](business/domains/condonation.md), [instituciones](business/domains/institutions.md), [acceso e identidad](business/domains/identity-access.md), [apoyo al estudiante](business/domains/student-support.md) y [monitoreo](business/domains/monitoring.md).

## Funcionalidades

[Índice de funcionalidades](features/README.md): una ficha por funcionalidad, con ruta feliz, excepciones, contrato, reglas, seguridad y persistencia. Agrupadas en `identity-access`, `institutions`, `beneficiaries`, `academic-tracking`, `grading-promotion`, `condonation`, `student-support` y `monitoring`.

## Arquitectura y diagramas

- [Visión general](architecture/overview.md), [contexto](architecture/system-context.md), [contenedores](architecture/containers.md), [componentes](architecture/components.md), [el worker](architecture/worker.md), [dependencias](architecture/dependencies.md) y [decisiones](architecture/architectural-decisions.md).
- [ADR](adr/ADR-004-one-schema-per-ies.md): [001](adr/ADR-001-ies-ports-and-deferred-validation.md), [002](adr/ADR-002-academic-periods-ports-and-lifecycle.md), [003](adr/ADR-003-shared-ports-and-zod.md) y [004](adr/ADR-004-one-schema-per-ies.md).
- Diagramas: [los 20 diagramas](diagrams/README.md), en dos niveles: [para la Alcaldía](diagrams/README.md#para-la-alcaldía) y [técnicos](diagrams/README.md#técnicos).

## API

[Visión de la API](api/README.md), [convenciones](api/conventions.md), [errores](api/errors.md), [autenticación](api/authentication.md) y [catálogo de rutas](api/endpoint-catalog.md), más un documento por dominio.

## Datos

[Modelo](database/data-model.md), [entidades](database/entities.md), [diccionario](database/data-dictionary.md), [migraciones](database/migrations.md) y [transacciones](database/transactions.md).

## Infraestructura y desarrollo

- [Infraestructura](infrastructure/README.md): [entornos](infrastructure/environments.md), [despliegue](infrastructure/deployment.md), [CI/CD](infrastructure/ci-cd.md) y [observabilidad](infrastructure/observability.md).
- [Puesta en marcha](development/setup.md), [convenciones](development/conventions.md) y [cómo contribuir](development/contributing.md).
- [Pruebas](testing/README.md): [estrategia](testing/strategy.md), [casos](testing/test-cases.md) y [huecos](testing/coverage-gaps.md).
- Guías técnicas: [demostración 2026](guides/demo-2026.md), [demostración de la plataforma](guides/demo-beca-de-tu-vida.md), [almacenamiento de archivos](guides/almacenamiento-archivos.md), [reglas de diseño de la base de datos](guides/reglas-diseno-base-de-datos.md) y [pruebas de seguridad de Redis](guides/pruebas-seguridad-redis.md).

## Seguridad

- [Auditoría vigente (2026-12-22)](security-audit/README.md): hallazgos, riesgos, matrices y plan de remediación. Es confidencial: no la publiques fuera del equipo.
- [Informe de seguridad del equipo](security/README.md) y [política de seguridad](../.github/SECURITY.md).
- [Deuda técnica](audit/technical-debt.md).

## Estado y auditorías previas

- [Auditorías](audits/README.md), con fecha y commit cada una: clean code, NestJS, estado del MVP, usuarios y permisos, historias frente al diseño funcional, y el estado del backend y de Redis del 22/12/2026.

## Cambios

[Changelog](changelog/README.md): historial por día y notas de cada rama en `changelog/unreleased/`.
