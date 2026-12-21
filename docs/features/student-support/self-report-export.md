# Exportación de autorreportes a XLSX

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado contra el código; las pruebas se leyeron, no se ejecutaron.

## Identificación

- **Caso de uso:** [UC-107](../../use-cases/student-support/UC-107-export-self-reports.md)
- **Dominio:** student-support · **Estado:** Implementado (límite de filas marcado como provisional).

## Objetivo

Descargar en formato institucional los autorreportes que cumplen los filtros de la lista.

## Actores

ADMIN, SUPERVISOR, IES_OPERATOR (`export`). `DETAILED` solo ADMIN.

## Precondiciones

Sesión vigente.

## Disparador

El usuario pide la descarga.

## Ruta feliz

1. `GET /api/v1/self-report-exports` con filtros y `format`.
2. Guardas y Zod estricto (sin paginación).
3. Si `DETAILED` y no ADMIN: 403.
4. Mismo alcance que la lista; hasta 10 000 filas ([query service](../../../app/src/modules/self-reports/services/self-report-query.service.ts#L68)).
5. `DETAILED`: respuestas con una consulta por IES y cada versión una vez.
6. Auditoría `REPORT_EXPORT` en transacción de `public` (formato, filtros, número de filas).
7. Libro XLSX en memoria y `StreamableFile` `self-reports.xlsx`.

## Flujos alternativos

- Sin coincidencias o filtro fuera de alcance: solo encabezados.
- Columnas: fecha, estudiante, documento, tendencia, IES, programa; `DETAILED` añade versión y una columna por pregunta (una por variante si cambió texto u opciones) ([workbook](../../../app/src/modules/self-reports/mapper/self-report-workbook.mapper.ts#L218)).

## Flujos de excepción

| HTTP            | Mensaje                                                                       | Condición                                     | Origen                                                                                             |
| --------------- | ----------------------------------------------------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 400             | Zod                                                                           | filtros o `format` inválidos, `page` presente | [schema](../../../app/src/modules/self-reports/schemas/self-report-query.schema.ts#L53)            |
| 400             | `The export would hold N self-reports; narrow the filters to 10000 or fewer.` | exceso                                        | [service](../../../app/src/modules/self-reports/services/self-report-query.service.ts#L77)         |
| 403             | `Only the administrator can export the answers of the self-reports.`          | `DETAILED` sin ADMIN (no se audita)           | [export service](../../../app/src/modules/self-reports/services/self-report-export.service.ts#L52) |
| 401 / 403 / 409 | guardas / estudiante sin permiso                                              |                                               |                                                                                                    |

## Postcondiciones

Fila de auditoría por cada exportación aceptada, escrita antes de generar el fichero.

## Contrato de API

### GET /api/v1/self-report-exports

Headers: `Authorization: Bearer <token>`. Query: `dateFrom`, `dateTo`, `documentNumber`, `iesId`, `programId` (como la lista), `format` = `SUMMARY` (defecto) o `DETAILED`.
Respuesta: binario, `Content-Type` XLSX, `Content-Disposition: attachment; filename="self-reports.xlsx"`. Códigos 200, 400, 401, 403, 429.

```
GET /api/v1/self-report-exports?format=SUMMARY&dateFrom=2027-03-01
```

## Reglas de negocio

| ID         | Regla                                     | Código                                                                                             |
| ---------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------- |
| BR-STS-018 | Respuestas exportables solo por ADMIN     | [visibility](../../../app/src/modules/self-reports/rules/answer-visibility.ts#L37)                 |
| BR-STS-019 | Máximo 10 000 filas                       | [query service](../../../app/src/modules/self-reports/services/self-report-query.service.ts#L34)   |
| BR-STS-020 | Toda exportación se audita sin las filas  | [export service](../../../app/src/modules/self-reports/services/self-report-export.service.ts#L75) |
| BR-STS-021 | El texto nunca se interpreta como fórmula | [xlsx-writer](../../../app/src/common/utils/xlsx-writer.ts#L16)                                    |

## Componentes involucrados

[ExportsController](../../../app/src/modules/self-reports/self-report-exports.controller.ts), [ExportService](../../../app/src/modules/self-reports/services/self-report-export.service.ts), [WorkbookMapper](../../../app/src/modules/self-reports/mapper/self-report-workbook.mapper.ts), `institutionalWorkbook`, DAO Prisma, `AuditLogger`.

## Seguridad

Capas comunes a todos los endpoints: prefijo `/api/v1` ([app.setup.ts](../../../app/src/app.setup.ts#L47)); autorización deny-by-default y `@RequirePermission` ([require-permission.decorator.ts](../../../app/src/common/decorators/require-permission.decorator.ts)); permisos por rol ([enums](../../../app/src/common/enums/index.ts)); límite de 100 peticiones por segundo por cuenta (o IP sin usuario) ([throttle.ts](../../../app/src/config/throttle.ts), [client-throttler.guard.ts](../../../app/src/common/guards/client-throttler.guard.ts)); las escrituras exigen además `X-CSRF-Token` ([csrf.ts](../../../app/src/config/csrf.ts), exenciones en [app.setup.ts](../../../app/src/app.setup.ts#L74)). Formatos de error: ver [índice de API](../../api/student-support.md#errores-comunes). Riesgos: fichero con datos personales y, en `DETAILED`, texto libre de salud; sin `Cache-Control: no-store` (F-STS-006) ni límite de concurrencia (F-STS-009); el documento filtrado queda en la auditoría (F-STS-007).

## Persistencia

Lectura de las vistas y `self_report_answers`; escritura en `public.audit_logs`.

## Diagramas

```mermaid
flowchart LR
  A["ADMIN"] --> U(("UC-107 Exportar"))
  O["IES_OPERATOR"] --> U
  S["SUPERVISOR"] --> U
```

```mermaid
sequenceDiagram
  actor U as Usuario
  participant E as ExportService
  participant DB as PostgreSQL
  U->>E: GET /self-report-exports
  E->>DB: filas en alcance
  E->>DB: respuestas y versiones si DETAILED
  E->>DB: auditar
  E-->>U: XLSX
```

```mermaid
flowchart TD
  A["Petición"] --> B{"DETAILED y no ADMIN"}
  B -- sí --> C["403"]
  B -- no --> D{"Más de 10000"}
  D -- sí --> E["400"]
  D -- no --> F["Auditar y generar"]
```

Sin ciclo de vida.

## Pruebas

- Existentes: [export.service.spec](../../../app/src/modules/self-reports/services/self-report-export.service.spec.ts), [workbook.spec](../../../app/src/modules/self-reports/mapper/self-report-workbook.mapper.spec.ts), [e2e](../../../app/test/self-reports.e2e-spec.ts#L638), [integración](../../../app/test/self-reports.integration-spec.ts#L807).
- No cubiertos: rendimiento o memoria con 10 000 filas; fallo de auditoría.
- Recomendados: los anteriores.

## Trazabilidad

| Comportamiento       | Archivo                                                                                     | Clase o función | Evidencia              |
| -------------------- | ------------------------------------------------------------------------------------------- | --------------- | ---------------------- |
| Restricción DETAILED | [service](../../../app/src/modules/self-reports/services/self-report-export.service.ts#L48) | `export`        | 403                    |
| Auditoría            | [service](../../../app/src/modules/self-reports/services/self-report-export.service.ts#L75) | `record`        | `REPORT_EXPORT`        |
| Columnas             | [mapper](../../../app/src/modules/self-reports/mapper/self-report-workbook.mapper.ts#L90)   | `toWorkbook`    | encabezados en español |
