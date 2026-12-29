# 2. Arquitectura actual

Monolito modular con dos procesos de la misma imagen, API y worker, más un vigilante que crea los esquemas de las universidades. Cada módulo sigue el recorrido controlador, servicio, reglas y DAO.

| Diagrama                                                         | Estado         |
| ---------------------------------------------------------------- | -------------- |
| [Contexto](diagrams/01-context.md)                               | Actual         |
| [Contenedores](diagrams/02-containers.md)                        | Actual         |
| [Componentes](diagrams/03-components.md)                         | Actual         |
| [Dependencias entre módulos](diagrams/04-module-dependencies.md) | Actual, medido |
| [Comunicación entre dominios](diagrams/05-domains.md)            | Actual         |
| [Solicitud HTTP](diagrams/06-http-request.md)                    | Actual         |
| [Autenticación y autorización](diagrams/07-auth.md)              | Actual         |
| [Acceso por universidad](diagrams/08-tenant-access.md)           | Actual         |
| [Procesamiento asíncrono](diagrams/09-async.md)                  | Actual         |
| [Eventos](diagrams/10-events.md)                                 | Actual         |
| [Arquitectura propuesta](diagrams/11-target.md)                  | **Objetivo**   |

## Patrones reales

| Patrón                                                     | Dónde                                  | Valoración                                 |
| ---------------------------------------------------------- | -------------------------------------- | ------------------------------------------ |
| Capas por módulo                                           | Todos                                  | Conservar                                  |
| DAO abstracto con implementación Prisma y doble en memoria | Casi todos                             | Conservar                                  |
| Puertos y adaptadores                                      | `common/ports`, solo donde hacen falta | Conservar                                  |
| Reglas puras                                               | `rules/`                               | Conservar                                  |
| Un esquema por universidad                                 | `database/`, ADR-004                   | Conservar; corregir la gestión de vistas   |
| Tabla de trabajos duradera                                 | `risk_jobs`, `report_exports`          | Conservar y tomar de modelo                |
| Eventos en memoria                                         | `in-process-event-publisher.ts`        | Solo para lo que se puede perder o repetir |
| Triggers como red de seguridad                             | Migraciones                            | Conservar                                  |
