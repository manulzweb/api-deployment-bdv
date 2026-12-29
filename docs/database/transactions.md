# Transacciones y concurrencia

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

## Puertos

| Puerto                    | Implementación                                                                                | Alcance                                                             |
| ------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `TransactionRunner`       | [`PrismaTransactionRunner`](../../app/src/database/prisma-transaction-runner.ts)              | Cliente `public`                                                    |
| `TenantTransactionRunner` | [`PrismaTenantTransactionRunner`](../../app/src/database/prisma-tenant-transaction-runner.ts) | Cliente del esquema de la IES                                       |
| `AuditLogger`             | [`PrismaAuditLogger`](../../app/src/database/prisma-audit-logger.ts)                          | Inserta en `public.audit_logs` con el mismo `tx` (público o de IES) |

Son transacciones interactivas de Prisma, con rollback si el callback lanza. Salvo indicación, usan el aislamiento por defecto de PostgreSQL (READ COMMITTED) y el timeout por defecto de Prisma. Una transacción de inquilino puede escribir en `public` con SQL calificado, así que el dato y su auditoría se confirman juntos. El almacenamiento de archivos, el correo y los eventos quedan fuera de la transacción.

Dos excepciones en la auditoría:

- [`AuditInterceptor`](../../app/src/common/interceptors/audit.interceptor.ts#L94) escribe después de la operación y solo registra el error si falla (F-DB-007). Hoy solo cubre la creación de usuarios: los cambios de nombre, rol, IES y estado se confirman junto con su auditoría.
- `PrismaAuditLogger` solo inserta `source_ip` si el servicio se la pasa, como hace el de usuarios (F-DB-006).

## Aislamientos y tiempos especiales

| Operación                                  | Configuración                                                                                                                                                     |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Informes                                   | `REPEATABLE READ`, 10 min, cursor `report_rows` por lotes de 500 ([`prisma-report-data.dao.ts`](../../app/src/modules/reports/dao/prisma-report-data.dao.ts#L48)) |
| Páginas de bienestar e historial de riesgo | `REPEATABLE READ` para que `total` coincida con `data`                                                                                                            |
| Invitación de estudiante                   | `FOR SHARE` sobre la cuenta mientras se envía el correo, timeout 60 s                                                                                             |

Cada sentencia del pool compartido está limitada a 15 s.

## Bloqueos explícitos

| Recurso                                    | Mecanismo                                                                                                                                                                         | Para qué                                                                          |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Fila de periodo                            | `FOR NO KEY UPDATE` en todo cambio del periodo o de su configuración por IES (`lockForChange`): abrir, cerrar, reabrir, editar, ampliar y solicitar, aprobar o rechazar el cierre | Dos cambios van uno tras otro, y esperan a las escrituras con `FOR SHARE`         |
| Periodo y configuración IES                | `FOR SHARE` con [`holdPeriod`](../../app/src/database/hold-period.ts) (fichas, notas, bienestar, generación y promociones); `FOR SHARE OF p` (riesgo)                             | No escribir sobre un cierre en curso                                              |
| Ficha, evaluación y excepción de promoción | `FOR UPDATE`                                                                                                                                                                      | Serializar cambios                                                                |
| Beneficiario                               | `FOR NO KEY UPDATE`                                                                                                                                                               | Serializar cambios sin frenar las filas que solo lo referencian (alertas, riesgo) |
| Fichas al reasignar modelo                 | `FOR UPDATE OF t ORDER BY t.id` y relectura de notas                                                                                                                              | Evitar cambiar fichas calificadas                                                 |
| Cuenta de estudiante                       | CTE con `FOR UPDATE`                                                                                                                                                              | Cambiar correo de forma atómica                                                   |
| Planes y evidencias de un beneficiario     | `pg_advisory_xact_lock(15, hashtext(beneficiaryId))`                                                                                                                              | Planes simultáneos y versiones de evidencia (solo con plan o versión anterior)    |
| Riesgo de un beneficiario                  | `pg_advisory_xact_lock(hashtextextended(["iesId","beneficiaryId"]))`                                                                                                              | Serializar worker y escrituras                                                    |
| Plan al subir evidencia                    | `FOR SHARE`                                                                                                                                                                       | El estado no cambia hasta el commit                                               |
| Administradores activos                    | `UPDATE` sobre las filas ACTIVE (el adaptador no tiene `FOR UPDATE`)                                                                                                              | No quedarse sin administradores                                                   |
| Triggers                                   | `FOR SHARE` sobre versión del modelo y ficha                                                                                                                                      | Publicación y cierre concurrentes                                                 |

### Orden de los bloqueos

Todas las escrituras académicas bloquean en este orden, para que no haya interbloqueos:

1. Periodo y después su configuración por IES. Una promoción toma primero el periodo evaluado y luego el siguiente.
2. Evaluación, y después su excepción o el beneficiario.
3. Ficha.
4. Riesgo del beneficiario.

Un cierre bloquea un solo periodo y ninguna ficha. Se usa `FOR NO KEY UPDATE` y no `FOR UPDATE`: también espera a los `FOR SHARE`, pero no frena a las filas que referencian el periodo.

### Una sola conexión por transacción

Lo que se lee dentro de una transacción usa su `tx`, también las tablas de `public` desde una transacción de inquilino (con SQL y el esquema escrito). Pedir otra conexión al pool con una ocupada puede dejar a todas esperándose. `period-closure.integration-spec.ts` recorre las escrituras críticas con `DB_POOL_MAX=1`.

## Compare-and-set e idempotencia

- Planes: `updateMany where { id, status: from }`. Evidencias: revisión solo si `status = 'PENDING'`. Certificación de condonación: solo si el beneficiario está `GRADUATED` con causa `GRADUATION` (`updateMany where { id, status, statusCause }`). Cambio de estado del beneficiario: compara estado y causa.
- Exportaciones: `lease_id` en cada actualización del worker.
- Cola de riesgo: `revision` distingue un trabajo reencolado del procesado.
- Unicidad como guardián: P2002 pasa a 409 con [`conflictOnDuplicate`](../../app/src/database/unique-conflict.ts) o errores de dominio. `ON CONFLICT DO NOTHING` en la creación de exportaciones.

## Colas en la base de datos

Diagrama: [eventos, colas y workers](../architecture/diagrams/tecnico/arquitectura.md#eventos-colas-y-workers).

El aplazamiento es exponencial (60 s por 2^intentos, máximo 3600 s). `report_exports` usa un patrón parecido: `SKIP LOCKED`, arriendo de 15 min, 3 intentos y expiración del archivo a las 24 h.

## Riesgos de concurrencia

| Id       | Riesgo                                                                                                                              | Certeza   |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------- |
| F-DB-012 | `upsertEvaluationInIes` hace `FOR UPDATE` sobre una fila que puede no existir; dos creaciones simultáneas darían P2002 sin traducir | potencial |
| F-DB-014 | El archivo se escribe antes de la transacción de evidencia: se descarta si falla, pero una caída del proceso deja un huérfano       | potencial |

Ninguno se reprodujo en ejecución.
