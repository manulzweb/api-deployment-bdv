# Registro, auditoría y monitoreo

> **CONFIDENCIAL.** Documento de una auditoría de seguridad autorizada. Uso restringido al equipo del proyecto y a quienes éste autorice. No contiene secretos ni datos personales. Análisis estático; no se ejecutaron pruebas.
>
> Versiones: `main` @ `4c8631c`, `origin/develop` @ `f967dee`. Estados: Confirmado, Potencial, Mitigado, No verificado, No aplicable.

## 1. Dos mecanismos de auditoría

| Mecanismo                                               | Dónde                                                                                                                                   | Atomicidad                                                                               | IP de origen                                                       |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Auditoría de servicio (`AuditLogger.record(entry, tx)`) | Beneficiarios, periodos, IES, modelos, programas y, en `develop`, evidencias, planes, promociones, riesgo, alertas, bienestar, exportes | **Misma transacción** (rollback probado)                                                 | **No** (`source_ip` no se inserta; `AuditEntry` no tiene campo IP) |
| `@Auditable` + `AuditInterceptor`                       | Solo `/users` (3 usos en `main`, 5 en `develop`)                                                                                        | **Después** de que el servicio confirmó; el `catch` solo hace `logger.error` (fail-open) | Sí                                                                 |

`audit_logs` es solo de inserción por trigger (rechaza UPDATE, DELETE y TRUNCATE) y el actor y su rol se derivan del servidor, no de la petición. El acceso a `GET /audit-entries` es solo para ADMIN y se filtra por alcance.

## 2. Estado por tema

| ID                                | Tema                                                                                                                                                                    | Sev.    | `main`                         | `develop`                                                                                                        |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| LG-001 / DB-004 / ID-014          | Auditoría de `/users` fuera de la transacción y fail-open; `oldValue` leído fuera del bloqueo                                                                           | P2      | **Confirmado**                 | **Persiste** (H-09 pendiente)                                                                                    |
| LG-002 / ID-006                   | Eventos de autenticación sin auditoría persistente (login ok y fallido, logout, solicitud de reset, `change-password`, revocación, usuario INACTIVE rechazado, 401/403) | P2 / P3 | **Confirmado**                 | **Parcial**: `LoginThrottle` registra `logger.warn` con digest HMAC; sin auditoría persistente ni log de 401/403 |
| LG-003 / DB-005 / DV-012          | `source_ip` nunca se guarda en auditorías de servicio; `userId ?? 'system'` y rol por subconsulta al insertar                                                           | P3      | **Confirmado**                 | **Confirmado**                                                                                                   |
| LG-004                            | Sin identificador de petición ni registro de acceso; imposible correlacionar log y bitácora                                                                             | P3      | **Confirmado**                 | **Persiste** (sin resultados de `requestId` / `x-request-id`)                                                    |
| LG-005 / DB-006 / DP-003 / DP-004 | PII y texto libre en bitácora inmutable                                                                                                                                 | P3 / P2 | **Confirmado**                 | **Confirmado y ampliado**                                                                                        |
| LG-006 / DB-003                   | La inmutabilidad depende del rol de BD; sin cadena de hashes ni copia externa                                                                                           | P3 / P2 | **Potencial** / **Confirmado** | **Persiste**                                                                                                     |
| LG-007 / DV-010 / DP-001          | Lecturas de datos personales y sensibles no se auditan; `GET /audit-entries` no audita su consulta                                                                      | P3 / P2 | **Confirmado**                 | **Confirmado**; solo se auditan la descarga de evidencias (falla cerrada) y la generación de exportes            |
| DV-009 / DP-007                   | Descarga de exportes sin auditar                                                                                                                                        | P3      | No aplicable                   | **Confirmado**                                                                                                   |
| LG-008 / DP-017                   | Sin filtro global de excepciones; errores Prisma pueden incluir valores; `risk_jobs.last_error` persiste texto                                                          | P3      | **Potencial**                  | **Potencial**                                                                                                    |
| LG-009                            | Sin alertas, retención ni rotación de logs (`logging:` ausente en compose)                                                                                              | P4      | **Confirmado**                 | **Persiste**; el plan prometía alertas por memoria y errores de escritura de Redis: no implementadas             |
| LG-010                            | Health solo liveness                                                                                                                                                    | P4      | **Confirmado**                 | **Mitigado** (`/health/ready`, con DX-006)                                                                       |
| LG-011                            | Login sin límite de fuerza bruta                                                                                                                                        | P2      | **Potencial**                  | **Mitigado**                                                                                                     |
| DB-007                            | `audit_logs.created_at` sin zona horaria con dos orígenes de valor                                                                                                      | P4      | **Potencial**                  | No verificado                                                                                                    |
| QA-001                            | `AuditInterceptor` y `GET /audit-entries` sin pruebas; `users.e2e-spec.ts` mockea `AuditService.record`                                                                 | P2      | **Confirmado**                 | **Persiste**                                                                                                     |
| DV-014                            | Aviso de alertas perdido si falla el correo; sin señal para operadores                                                                                                  | P3      | No aplicable                   | **Confirmado**                                                                                                   |

## 3. Eventos que deben registrarse y su estado

| Evento                                                   | `main`                          | `develop`              |
| -------------------------------------------------------- | ------------------------------- | ---------------------- |
| Alta, cambio de rol y desactivación de usuario           | Parcial (post-hoc, fail-open)   | Parcial                |
| Cambio de estado de beneficiario, periodo, IES, modelo   | Sí (misma transacción)          | Sí                     |
| Login ok / fallido / bloqueado                           | No                              | Solo `warn` con digest |
| Logout, `change-password`, reset solicitado              | No                              | No                     |
| Reset completado                                         | Sí                              | Sí                     |
| 401 / 403                                                | No                              | No                     |
| Descarga de evidencia                                    | No aplicable                    | Sí (falla cerrada)     |
| Generación de exporte                                    | No aplicable                    | Sí                     |
| Descarga de exporte                                      | No aplicable                    | **No**                 |
| Lectura de bienestar, autorreportes, `risk-explanations` | No aplicable                    | **No**                 |
| Fallo del propio insert de auditoría                     | `logger.error` solo en `/users` | Igual                  |

## 4. Monitoreo

- **Confirmado**: no hay métricas ni alertas (picos de 401/403, mensaje `Failed to audit`, memoria o errores de Redis), ni centralización o SIEM, ni política de retención de `audit_logs`.
- Logs en JSON solo en producción; `describeError` redacta correos, URL y tokens; los logs de recuperación no incluyen destinatario (**Mitigado**).
- Readiness: `main` solo liveness; `develop` agrega `/health/ready` público con consulta a PostgreSQL por llamada (DX-006).

## 5. Recomendaciones

1. Mover la auditoría de `/users` a `UsersService` dentro de `withAdminsLocked` con `oldValue` leído dentro del bloqueo y fallo cerrado (LG-001).
2. Contexto de petición con `AsyncLocalStorage` (IP, `requestId`, sesión) hacia `AuditLogger`; columna `request_id` y cabecera `X-Request-Id` (LG-003, LG-004).
3. Eventos de autenticación estructurados (`databaseHooks.session.create.after`, `hooks.after`) y un filtro de excepciones para 401/403, sin correo en claro.
4. Auditoría de lectura solo con metadatos, con muestreo para listados; auditar descargas de exportes.
5. Rol de aplicación sin propiedad de `audit_logs` (solo `SELECT, INSERT`), réplica a almacenamiento externo y, opcionalmente, cadena de hashes.
6. Rotación de logs, retención definida, alertas sobre `Failed to audit` y sobre recursos de Redis.

## 6. No verificado

Destino y retención reales de los logs en producción; ejecución de las pruebas de auditoría (la lectura de tests no equivale a ejecución); roles reales de BD que determinan LG-006.
