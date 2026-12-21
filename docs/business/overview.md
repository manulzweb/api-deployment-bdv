# Beca de tu Vida: visión general

> Rama documentada: `feature/mvp-pendientes` · Commit: `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Qué es

Backend (API REST, NestJS y PostgreSQL) de la plataforma con la que la Secretaría de Educación hace seguimiento a los becarios del programa "Beca de tu Vida" en varias instituciones de educación superior (IES): notas por cortes, promoción de semestre, bienestar, autorreportes, plan de condonación con evidencias, riesgo, alertas y reportes. El objetivo y el alcance de negocio provienen del [diseño funcional](../diseno-funcional/diseno-funcional-v1.0.md); lo que aquí se describe como existente se comprobó en `app/src`.

Este repositorio contiene solo el backend. No hay interfaz web ni portal de estudiante en él.

## Ciclo del programa

```mermaid
flowchart LR
  A["Configurar IES, programas y modelo"] --> B["Abrir periodo"]
  B --> C["Fichas: cortes, asistencia, inglés"]
  C --> D["Cierre de ficha y periodo"]
  D --> E["Evaluación y promoción"]
  E --> B
  E --> F["Egresado"]
  F --> G["Condonado"]
  C --> H["Riesgo y alertas"]
  I["Autorreportes y bienestar"] --> H
  J["Plan de condonación y evidencias"] --> H
  J --> G
```

## Dominios

| Dominio                             | Resumen                                           | Estado general            |
| ----------------------------------- | ------------------------------------------------- | ------------------------- |
| Identidad y acceso                  | [identity-access](domains/identity-access.md)     | Implementado              |
| Instituciones                       | [institutions](domains/institutions.md)           | Implementado              |
| Becarios                            | [beneficiaries](domains/beneficiaries.md)         | Parcialmente implementado |
| Seguimiento académico               | [academic-tracking](domains/academic-tracking.md) | Parcialmente implementado |
| Modelos de calificación y promoción | [grading-promotion](domains/grading-promotion.md) | Parcialmente implementado |
| Acompañamiento al estudiante        | [student-support](domains/student-support.md)     | Parcialmente implementado |
| Condonación                         | [condonation](domains/condonation.md)             | Parcialmente implementado |
| Monitoreo                           | [monitoring](domains/monitoring.md)               | Parcialmente implementado |

Ver también [actores](actors.md), [reglas transversales](business-rules.md), [glosario](glossary.md) y [decisiones de arquitectura](../architecture/architectural-decisions.md).

## Cómo funciona por dentro (resumen)

- Todas las rutas cuelgan de `/api/v1`, salvo `GET /health` ([`app.setup.ts`](../../app/src/app.setup.ts)); better-auth atiende además `/api/auth/*`.
- Autorización denegada por defecto, permisos por rol ([`enums`](../../app/src/common/enums/index.ts)) y alcance por IES o estudiante ([`scope.service.ts`](../../app/src/modules/auth/services/scope.service.ts)).
- Un esquema de PostgreSQL por IES para los datos de becarios, y `public` para lo compartido.
- Trabajo en segundo plano dentro del propio proceso de la API: cola de riesgo y de exportaciones en PostgreSQL, barrido de alertas y avisos con temporizadores, y un bus de eventos en memoria.

## Pedido por el diseño funcional y ausente en el código

Ninguno de estos puntos debe leerse como funcionalidad existente. "Fase" indica lo que el propio diseño (sección 14) deja fuera del MVP.

| #   | Pedido (diseño)                                                                                                                  | Estado                                | Evidencia                                                                                                                                                                                                      |
| --- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Perfil Consulta / Auditor (§3.1, §11)                                                                                            | No implementado                       | El enum `Role` solo tiene `ADMIN`, `SUPERVISOR`, `IES_OPERATOR` y `STUDENT` ([`enums`](../../app/src/common/enums/index.ts)).                                                                                  |
| 2   | Entrevistas por rol, con evidencias y reporte por IES (F7.2, F7.4; Fase 2)                                                       | No implementado                       | Existe el modelo `Interview` en el esquema de IES y el motor de riesgo lo lee, pero ningún controlador ni DAO escribe en `interviews`; solo el seed ([`02-tenant.sql`](../../app/prisma/seeds/02-tenant.sql)). |
| 3   | Registro por asignaturas y créditos (M5), modelos M6 y M7 (Fase 2)                                                               | No implementado                       | `subject_records` solo lo escribe el seed; no hay ruta que lo registre.                                                                                                                                        |
| 4   | Simulador de modelo (Fase 2)                                                                                                     | No implementado                       | No hay ruta ni servicio de simulación en `modules/grading-models`.                                                                                                                                             |
| 5   | Informes de promociones y de bitácora (§9.3)                                                                                     | No implementado                       | `ReportType`: `COMPLIANCE`, `GRADES`, `RISK`, `CONDONATION_PLANS`.                                                                                                                                             |
| 6   | Reportes ejecutivos en PDF (F12.4)                                                                                               | No implementado                       | La exportación asíncrona genera libros de Excel ([`report-workbook.ts`](../../app/src/modules/reports/mapper/report-workbook.ts)).                                                                             |
| 7   | Consentimiento y anonimización de estadísticas (§12)                                                                             | No implementado                       | No hay campo, ruta ni regla de consentimiento o anonimización en `app/src`. Sí hay acceso restringido por rol y alcance.                                                                                       |
| 8   | Notificaciones dentro de la aplicación (F8.6)                                                                                    | Parcialmente implementado             | Los avisos salen por correo; `modules/notifications` no expone controlador.                                                                                                                                    |
| 9   | Catálogo de actividades configurable desde la plataforma (F9.1)                                                                  | Parcialmente implementado             | Solo `GET /condonation-plans/activity-catalog`; la carga llega por migración.                                                                                                                                  |
| 10  | Decisión "Solicitar ajustes" en la revisión del plan (F9.4)                                                                      | No implementado                       | `PlanReviewDecision` solo admite `APPROVE` y `REJECT`.                                                                                                                                                         |
| 11  | Escalamiento tras rechazos repetidos (§13)                                                                                       | No implementado                       | `rejectionCount` se incrementa ([`plan-workflow.service.ts`](../../app/src/modules/condonation-plans/services/plan-workflow.service.ts)) pero ninguna regla lo compara con un límite.                          |
| 12  | Documento "acta de cierre" al condonar (F9.9)                                                                                    | Parcialmente implementado             | `POST /condonation-plans/:id/close` guarda un registro de cierre y pasa a `CONDONED`; no genera un documento.                                                                                                  |
| 13  | Evidencias en Excel (F10.2)                                                                                                      | No implementado (decisión del equipo) | El enum `EvidenceFileFormat` admite PDF, Word, PNG y JPG.                                                                                                                                                      |
| 14  | Evidencia obligatoria configurable por modalidad (F10.5)                                                                         | No implementado                       | El cierre exige al menos una evidencia aceptada y ninguna pendiente, igual para todos ([`closure.service.ts`](../../app/src/modules/condonation-plans/services/closure.service.ts)).                           |
| 15  | Analítica predictiva, app móvil, integración con sistemas de las IES, firmas digitales, georreferenciación, API pública (Fase 3) | No implementado                       | Sin módulos correspondientes en `app/src/modules`.                                                                                                                                                             |

Los huecos de detalle de cada funcionalidad se documentan en las carpetas de `docs/features/`.

## Documentación previa

Las especificaciones en `specs/`, las guías y las auditorías de `docs/` son material de intención o histórico. Varias afirman que hay módulos pendientes que ya existen (o al revés en detalles). Para el comportamiento actual manda el código.
