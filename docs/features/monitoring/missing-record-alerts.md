# Barrido de registros faltantes

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

- Nombre: Barrido de registros faltantes
- Dominio: monitoring (notifications)
- Estado: Implementado

## Objetivo

Abrir y cerrar solas las alertas por cortes de notas y autorreportes faltantes.

## Actores

Sistema (`AlertSweep`, `AlertDetectionService`).

## Precondiciones

IES con `schemaName` y estado distinto de `INACTIVE`; periodo `OPEN`.

## Disparador

Trabajo programado `alert-detection`, cada 15 minutos, en el proceso `worker` ([`background-jobs.ts`](../../../app/src/config/background-jobs.ts)).

## Ruta feliz

1. Obtiene hasta 100 periodos `OPEN` e IES elegibles ([`alert-sweep.service.ts`](../../../app/src/modules/notifications/alert-sweep.service.ts)).
2. Por IES y periodo: si la IES cerró el periodo, omite la detección ([`alert-detection.service.ts:15`](../../../app/src/modules/notifications/alert-detection.service.ts#L15)).
3. Plazo efectivo = mayor entre `gradeDeadline` y `extendedDeadline`; si ya pasó, busca fichas de beneficiarios seguidos sin algún componente obligatorio `SUBMITTED` ([`prisma-alert-sweep.dao.ts:47`](../../../app/src/modules/notifications/dao/prisma-alert-sweep.dao.ts#L47)).
4. Ventanas de autorreporte terminadas, con nombre y en mes válido; beneficiarios `ACTIVE` admitidos antes del fin que no enviaron ([`prisma-alert-sweep.dao.ts:76`](../../../app/src/modules/notifications/dao/prisma-alert-sweep.dao.ts#L76)).
5. `reconcile` en una transacción: cierra las alertas sin causa y abre las que faltan con su primera fila de historial ([`prisma-alert-sweep.dao.ts:104`](../../../app/src/modules/notifications/dao/prisma-alert-sweep.dao.ts#L104)).

## Flujos alternativos

- Plazo no vencido: la lista de causas de corte es vacía y por tanto se cierran las abiertas de ese tipo, incluso tras conceder una prórroga (F-MON-007).
- Cerrada por persona después de surgir la causa: no se recrea.
- Cerrada automáticamente (`Resolved by the student record.`): puede recrearse si la causa reaparece.

## Flujos de excepción

| Condición                | Efecto                                                                                                                  | Origen                                                                                              |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Fallo en una IES         | Log `Alert sweep failed for IES <id>: ...` y continúa                                                                   | [`alert-sweep.service.ts`](../../../app/src/modules/notifications/alert-sweep.service.ts)           |
| Fallo global             | Aviso `Job alert-detection failed, attempt n of 3: ...`; BullMQ reintenta                                               | [`worker.service.ts`](../../../app/src/background/worker.service.ts)                                |
| Pasada anterior en curso | Solo coinciden si una dura más de 15 minutos; el índice único `alerts_open_cause_key` impide alertas abiertas repetidas | [`prisma-alert-sweep.dao.ts`](../../../app/src/modules/notifications/dao/prisma-alert-sweep.dao.ts) |

## Postcondiciones

Una alerta abierta por beneficiario, tipo y periodo mientras la causa exista. Al cerrar el periodo, el barrido deja de revisarlo y sus alertas quedan abiertas (F-MON-008).

## Contrato de API

No aplica: sin endpoints. Las alertas se consultan con los de [alertas](alerts.md).

## Reglas de negocio

| ID         | Regla                                                                                                                                        | Código                                                                                                       |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| BR-MON-031 | El barrido recorre cada 15 min las IES con esquema y no `INACTIVE`, sobre los periodos `OPEN`.                                               | [`alert-sweep.service.ts`](../../../app/src/modules/notifications/alert-sweep.service.ts)                    |
| BR-MON-032 | `CUTOFF_MISSING`: tras el plazo efectivo (el mayor entre `gradeDeadline` y la prórroga), ficha sin algún componente obligatorio `SUBMITTED`. | [`alert-detection.service.ts:19`](../../../app/src/modules/notifications/alert-detection.service.ts#L19)     |
| BR-MON-033 | `SELF_REPORT_MISSING`: beneficiario `ACTIVE` sin autorreporte en una ventana ya terminada y posterior a su admisión.                         | [`prisma-alert-sweep.dao.ts:76`](../../../app/src/modules/notifications/dao/prisma-alert-sweep.dao.ts#L76)   |
| BR-MON-034 | Si la IES cerró el periodo, sus alertas de registros faltantes no se tocan.                                                                  | [`alert-detection.service.ts:17`](../../../app/src/modules/notifications/alert-detection.service.ts#L17)     |
| BR-MON-035 | Las alertas abiertas sin causa vigente se cierran con `Resolved by the student record.`                                                      | [`prisma-alert-sweep.dao.ts:113`](../../../app/src/modules/notifications/dao/prisma-alert-sweep.dao.ts#L113) |
| BR-MON-036 | Una alerta cerrada por una persona después de surgir la causa no se vuelve a abrir.                                                          | [`prisma-alert-sweep.dao.ts:154`](../../../app/src/modules/notifications/dao/prisma-alert-sweep.dao.ts#L154) |

## Componentes involucrados

[`alert-sweep.module.ts`](../../../app/src/modules/notifications/alert-sweep.module.ts), [`alert-sweep.service.ts`](../../../app/src/modules/notifications/alert-sweep.service.ts), [`alert-detection.service.ts`](../../../app/src/modules/notifications/alert-detection.service.ts), [`prisma-alert-sweep.dao.ts`](../../../app/src/modules/notifications/dao/prisma-alert-sweep.dao.ts), [`sweep-rules.ts`](../../../app/src/modules/notifications/rules/sweep-rules.ts).

## Seguridad

Proceso interno. No audita. Los cierres automáticos no escriben `alert_history` (F-MON-004).

## Persistencia

Lee `public.ies`, `public.period_ies_configs`, `public.grading_model_components`, `<ies>.tracking_records`, `cutoff_grades`, `beneficiaries`, `self_reports`; escribe `<ies>.alerts` y `alert_history`. Entre instancias, `skipDuplicates` y el índice único parcial evitan duplicados.

## Pruebas

Existentes: [`alert-detection.service.spec.ts`](../../../app/src/modules/notifications/alert-detection.service.spec.ts) (plazo, prórroga, IES cerrada), [`sweep-rules.spec.ts`](../../../app/src/modules/notifications/rules/sweep-rules.spec.ts), [`alerts.integration-spec.ts`](../../../app/test/alerts.integration-spec.ts) (una alerta por causa, cierre, descarte, estado no activo).

No cubierto: fallo de una IES, dos instancias simultáneas, periodo que se cierra con alertas abiertas, componentes no obligatorios.

## Trazabilidad

| Comportamiento | Archivo                                                                                                      | Clase o función               | Evidencia   |
| -------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------- | ----------- |
| Plazo efectivo | [`alert-detection.service.ts:19`](../../../app/src/modules/notifications/alert-detection.service.ts#L19)     | `AlertDetectionService.check` | spec        |
| Reconciliación | [`prisma-alert-sweep.dao.ts:104`](../../../app/src/modules/notifications/dao/prisma-alert-sweep.dao.ts#L104) | `reconcile`                   | integración |
