# Observabilidad

> Documentado sobre `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

Estado: **Parcialmente implementado**. Hay logs, auditoría y una sonda de vida; no hay métricas, trazas ni identificador de correlación.

## Health

`GET /health`: público, sin prefijo ni versión, sin límite de peticiones; responde `200 {"status":"ok"}`. Es solo de vida (_liveness_): no consulta PostgreSQL ([`health.service.ts`](../../app/src/modules/health/health.service.ts#L6)). No hay sonda de disponibilidad (_readiness_) ni `HEALTHCHECK` de la API.

## Logs

- `Logger` de NestJS; en producción `ConsoleLogger({ json: true })` ([`main.ts`](../../app/src/main.ts#L20)).
- No hay registro de peticiones HTTP ni de accesos.
- Los errores que se registran en segundo plano pasan por [`describeError`](../../app/src/common/utils/error-details.ts), que conserva nombre, códigos y mensaje y oculta correos, URL y tokens de restablecimiento. No todos los `logger.error` lo usan (por ejemplo, el del pool usa `error.message`).
- Las excepciones no controladas responden 500 genérico.

## Auditoría

| Mecanismo                                                                                   | Comportamiento                                                                                                                                               |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `AuditLogger` (servicios)                                                                   | Escribe en la misma transacción que el cambio                                                                                                                |
| `@Auditable` + [`AuditInterceptor`](../../app/src/common/interceptors/audit.interceptor.ts) | Solo en rutas marcadas (controlador de usuarios). Escribe después de la respuesta del servicio; si falla, se registra el error y **no se deshace el cambio** |

El interceptor exige usuario autenticado, valida `reason` (mínimo 5 caracteres si es obligatorio, máximo 500), guarda valor anterior y resumen, y usa `request.ip` según `TRUST_PROXY_HOPS`. [`sanitizeAuditValue`](../../app/src/common/utils/sanitize-audit-value.ts) oculta claves que contienen `password`, `secret`, `token`, `authorization`, `apikey` o `cookie`, binarios y cadenas de más de 10 000 caracteres. No oculta datos personales como el correo.

## Procesos en segundo plano

| Proceso                                                                                                                | Mecanismo                                                   | Consideraciones                                                                |
| ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Riesgo ([`risk-worker.service.ts`](../../app/src/modules/risk/services/risk-worker.service.ts))                        | cada 5 s, trabajos arrendados en PostgreSQL, con reintentos | logs de fallo por intento                                                      |
| Reportes ([`report-export-worker.service.ts`](../../app/src/modules/reports/services/report-export-worker.service.ts)) | cada 5 s, arriendo de 15 min, 3 intentos                    | correo de éxito o fallo                                                        |
| Alertas ([`alert-sweep.service.ts`](../../app/src/modules/notifications/alert-sweep.service.ts))                       | temporizadores de detección y aviso                         | cada instancia los ejecuta; no hay elección de líder                           |
| Eventos ([`in-process-event-publisher.ts`](../../app/src/common/ports/in-process-event-publisher.ts))                  | en proceso, en orden de registro                            | un manejador que falla se registra y no se reintenta; los eventos no persisten |
| Migrador de IES                                                                                                        | proceso aparte                                              | imprime solo si migra o falla                                                  |

## Cierre

`enableShutdownHooks`: los trabajadores detienen temporizadores y esperan la pasada en curso, Prisma se desconecta y el pool se cierra.

## Límites operativos

| Límite                             | Valor                                                | Ámbito                       |
| ---------------------------------- | ---------------------------------------------------- | ---------------------------- |
| Peticiones                         | 100 por segundo por cuenta o IP                      | en memoria de cada instancia |
| Pool de base                       | 10, espera de conexión 5 s, `statement_timeout` 15 s | por instancia                |
| Subidas de evidencias concurrentes | 8, `Retry-After` 10 s                                | por instancia                |
| Archivo subido                     | 10 MiB                                               | por petición                 |

## Recomendado

Sonda de disponibilidad que consulte PostgreSQL, registro de peticiones con identificador de correlación, métricas de colas y alarmas sobre fallos de auditoría y trabajadores.
