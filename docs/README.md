# Documentación técnica

Punto de entrada de `docs/`. Las historias, requisitos y tareas viven en [`specs/`](../specs/constitution.md); las reglas para personas y agentes, en [`ai/instructions/AGENTS.md`](../ai/instructions/AGENTS.md). El contrato de la API es [`openapi.json`](api/openapi.json), generado desde el código.

## Producto y negocio

- [Diseño funcional v1.0](diseno-funcional/diseno-funcional-v1.0.md) (también en PDF).
- [Visión general](business/overview.md), [actores](business/actors.md), [reglas de negocio](business/business-rules.md) y [glosario](business/glossary.md).
- Resumen por dominio: [becarios](business/domains/beneficiaries.md), [seguimiento académico](business/domains/academic-tracking.md), [modelos y promoción](business/domains/grading-promotion.md), [condonación](business/domains/condonation.md), [instituciones](business/domains/institutions.md), [acceso e identidad](business/domains/identity-access.md), [apoyo al estudiante](business/domains/student-support.md) y [monitoreo](business/domains/monitoring.md).

## Arquitectura y diagramas

- [Visión general](architecture/overview.md), [contexto](architecture/system-context.md), [contenedores](architecture/containers.md), [componentes](architecture/components.md), [el worker](architecture/worker.md), [dependencias](architecture/dependencies.md) y [decisiones](architecture/architectural-decisions.md).
- [ADR](architecture/adr/ADR-004-one-schema-per-ies.md): [001](architecture/adr/ADR-001-ies-ports-and-deferred-validation.md), [002](architecture/adr/ADR-002-academic-periods-ports-and-lifecycle.md), [003](architecture/adr/ADR-003-shared-ports-and-zod.md) y [004](architecture/adr/ADR-004-one-schema-per-ies.md).
- Diagramas: [los 20 diagramas](architecture/diagrams/README.md), en dos niveles: [para la Alcaldía](architecture/diagrams/README.md#para-la-alcaldía) y [técnicos](architecture/diagrams/README.md#técnicos).

## API

El contrato es [`openapi.json`](api/openapi.json), generado desde el código. En desarrollo se consulta en `http://localhost:3000/api/docs`.

## Datos

[Modelo](database/data-model.md), [entidades](database/entities.md), [diccionario](database/data-dictionary.md), [migraciones](database/migrations.md) y [transacciones](database/transactions.md).

## Infraestructura y desarrollo

- [Infraestructura](operations/README.md): [entornos](operations/environments.md), [despliegue](operations/deployment.md), [CI/CD](operations/ci-cd.md) y [observabilidad](operations/observability.md).
- [Puesta en marcha](development/setup.md), [convenciones](development/conventions.md) y [cómo contribuir](development/contributing.md).
- [Pruebas](testing/README.md): [estrategia](testing/strategy.md), [casos](testing/test-cases.md) y [huecos](testing/coverage-gaps.md).
- Guías técnicas: [despliegue paso a paso](guides/despliegue-paso-a-paso.md), [demostración 2026](guides/demo-2026.md), [demostración de la plataforma](guides/demo-beca-de-tu-vida.md), [almacenamiento de archivos](guides/almacenamiento-archivos.md), [reglas de diseño de la base de datos](guides/reglas-diseno-base-de-datos.md) y [pruebas de seguridad de Redis](guides/pruebas-seguridad-redis.md).

## Seguridad

- [Auditoría vigente (2026-12-22)](audits/security/README.md): hallazgos, riesgos, matrices y plan de remediación. Es confidencial: no la publiques fuera del equipo.
- [Informe de seguridad del equipo](security/README.md) y [política de seguridad](../SECURITY.md).
- [Auditoría de arquitectura (2026-12-28)](audits/architecture/README.md): puntuación, hallazgos y plan de mejora. Es confidencial: no la publiques fuera del equipo.
- [Deuda técnica](audits/technical-debt/technical-debt.md).
- [Requisitos, estructura y SOLID (2026-12-23)](audits/23-12-2026-requisitos-y-solid.md): foto de `fix/production-blockers` en `6d6d507`; parte de sus hallazgos ya está corregida.

## Cambios

[Changelog](changelog/README.md): historial por día y notas de cada rama en `changelog/unreleased/`.

## Operación y referencia

- [API](api/README.md) y [un esquema por IES](database/multi-tenancy.md).
- [Controles de calidad](development/quality-gate.md).
- Procedimientos: [copia](operations/runbooks/backup.md), [restauración](operations/runbooks/restore.md), [vuelta atrás](operations/runbooks/rollback.md) e [incidentes](operations/runbooks/incident-response.md).
