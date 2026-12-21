# Actores

> Rama documentada: `feature/mvp-pendientes` · Commit: `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Fuente: enum `Role` y matriz de permisos en [`common/enums/index.ts`](../../app/src/common/enums/index.ts), política de alcance en [`access.policy.ts`](../../app/src/common/guards/access.policy.ts).

## Personas

| Actor                          | Rol en código  | Alcance            | Qué puede hacer (resumen)                                                                                                                                                                                 |
| ------------------------------ | -------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Administrador de la Secretaría | `ADMIN`        | Global             | Configura IES, programas, periodos, modelos y cuestionarios; gestiona becarios y usuarios; aprueba cierres, excepciones de promoción y planes; consulta bitácora y reportes.                              |
| Supervisor de la Secretaría    | `SUPERVISOR`   | Global             | Consulta becarios y reportes, exporta, aprueba planes (`plan:approve`) y revierte la pérdida del beneficio (`benefit:reverse`).                                                                           |
| Operador de IES                | `IES_OPERATOR` | Su IES             | Gestiona becarios, registra fichas y bienestar, solicita cierres, promueve, prepara planes, carga evidencias y exporta. Configura el modelo de su IES solo si la IES lo delega (`delegatesGradingModel`). |
| Becario                        | `STUDENT`      | Su propio registro | Diligencia autorreportes, registra actividades de su plan, carga evidencias y consulta lo que las rutas con `reports:view` le limitan a sí mismo.                                                         |

## Notas sobre lo que cada actor no puede

- El `ADMIN` no registra fichas (`tracking-record:create`), no diligencia autorreportes, no edita el contenido de planes (`plan:edit`) ni registra bienestar (`wellbeing:record`); este último es solo del operador.
- El becario no tiene `students:view`, por lo que no consulta las rutas de `/beneficiaries`.
- El operador no aprueba planes, cierres ni excepciones.
- El perfil de solo lectura "Consulta / Auditor" del diseño no existe.
- Las cuentas de becario nacen con su registro de beneficiario (con invitación para fijar contraseña); `/users` solo asigna `ADMIN`, `SUPERVISOR` e `IES_OPERATOR` ([`users.types.ts`](../../app/src/modules/users/users.types.ts)).

## Actores no humanos

| Actor                       | Qué hace                                                                                                                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Trabajador de riesgo        | Procesa periódicamente la cola de recálculo ([`risk-worker.service.ts`](../../app/src/modules/risk/services/risk-worker.service.ts)).                                                       |
| Barrido de alertas          | Detecta cortes o autorreportes faltantes cada 15 minutos y envía avisos cada minuto ([`alert-sweep.service.ts`](../../app/src/modules/notifications/alert-sweep.service.ts)).               |
| Trabajador de exportaciones | Genera los reportes encolados ([`report-export-worker.service.ts`](../../app/src/modules/reports/services/report-export-worker.service.ts)).                                                |
| Manejadores de eventos      | Generan fichas al abrir periodos, evalúan promociones al cerrarlos y notifican fechas límite ([`in-process-event-publisher.ts`](../../app/src/common/ports/in-process-event-publisher.ts)). |
| Migrador de IES             | Proceso aparte que crea y migra el esquema de cada IES (servicio `tenant-migrator` de Docker Compose).                                                                                      |
| Servidor SMTP               | Entrega invitaciones, recuperación de contraseña y avisos.                                                                                                                                  |

El diagrama de casos de uso de cada dominio está en `docs/diagrams/use-cases/`, enlazado desde los [resúmenes de dominio](domains/).
