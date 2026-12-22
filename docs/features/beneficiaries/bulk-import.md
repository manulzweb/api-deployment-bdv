# Importación masiva de beneficiarios desde Excel

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado por lectura de código; las pruebas no se ejecutaron.

## Identificación

- Casos de uso: [UC-048](../../use-cases/beneficiaries/UC-048-review-import-workbook.md), [UC-049](../../use-cases/beneficiaries/UC-049-import-beneficiaries.md)
- Dominio: beneficiaries · Estado: **Implementado**

## Objetivo

Revisar un libro XLSX sin guardar nada y registrar de forma individual cada fila válida, con informe de rechazos.

## Actores

`ADMIN` e `IES_OPERATOR` (`students:manage`, [`beneficiary-import.controller.ts:78`](../../../app/src/modules/beneficiaries/beneficiary-import.controller.ts#L78)).

## Precondiciones

Sesión y token CSRF; menos de 2 revisiones o importaciones en curso en la instancia.

## Disparador

`POST /api/v1/beneficiaries/import/validate` o `POST /api/v1/beneficiaries/import`.

## Ruta feliz

1. Seguridad común.
2. `ConcurrencyLimitInterceptor` toma un permiso antes de leer el cuerpo ([`beneficiary-import.controller.ts:59`](../../../app/src/modules/beneficiaries/beneficiary-import.controller.ts#L59), [`concurrency-limit.interceptor.ts:42-75`](../../../app/src/common/interceptors/concurrency-limit.interceptor.ts#L42)).
3. Multer recibe en memoria un único archivo en el campo `file` (máx. 2 MiB, sin otros campos) ([`beneficiary-import.controller.ts:90-92`](../../../app/src/modules/beneficiaries/beneficiary-import.controller.ts#L90)).
4. Se exige extensión `.xlsx` ([`beneficiary-import.service.ts:111-114`](../../../app/src/modules/beneficiaries/beneficiary-import.service.ts#L111)).
5. El lector comprueba firma ZIP y tamaño, descomprime solo las partes necesarias contando bytes y lee la primera hoja ([`xlsx-reader.ts:59-94`](../../../app/src/modules/beneficiaries/import/xlsx-reader.ts#L59)).
6. El validador comprueba cabeceras, tipos de celda, esquema del alta y duplicados internos ([`beneficiary-import.validator.ts:57-101`](../../../app/src/modules/beneficiaries/import/beneficiary-import.validator.ts#L57)).
7. Revisión: cada fila válida pasa `validateRegistration` (alcance, programa, esquema, documento, correo); no escribe ([`beneficiary-import.service.ts:72-93`](../../../app/src/modules/beneficiaries/beneficiary-import.service.ts#L72)).
8. Importación: cada fila válida pasa por `create`, con su propia transacción, cuenta, auditoría e invitación ([`beneficiary-import.service.ts:49-69`](../../../app/src/modules/beneficiaries/beneficiary-import.service.ts#L49), [registro](registration.md)).
9. Responde `200` con el informe ordenado por fila.

## Flujos alternativos

- Filas sin valores: se ignoran, sin alterar la numeración de Excel ([`xlsx-reader.ts:528-532`](../../../app/src/modules/beneficiaries/import/xlsx-reader.ts#L528)).
- La columna `sex` es opcional ([`beneficiary-import.validator.ts:121-123`](../../../app/src/modules/beneficiaries/import/beneficiary-import.validator.ts#L121)).
- Rechazo de negocio: la fila entra en `rejected` y se continúa ([`beneficiary-import.service.ts:131-165`](../../../app/src/modules/beneficiaries/beneficiary-import.service.ts#L131)).
- Reintento del mismo archivo: las filas ya guardadas salen como `ALREADY_REGISTERED`.

## Plantilla

Fila 1 con cabeceras exactas, en cualquier orden ([`import-template.ts:7-42`](../../../app/src/modules/beneficiaries/import/import-template.ts#L7)):

| Columna                                                                                                | Tipo de celda                                                                |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| `fullName`, `documentNumber`, `email`, `phone`, `sex` (opcional), `originSchool`, `iesId`, `programId` | texto obligatorio (un número se rechaza para no perder ceros)                |
| `currentSemester`, `cohortYear`                                                                        | entero numérico o texto de dígitos                                           |
| `admissionDate`                                                                                        | texto `YYYY-MM-DD` o serial entero de Excel (sistemas 1900 desde 61, y 1904) |

Fórmulas, booleanos, errores y fechas con hora se rechazan ([`beneficiary-import.validator.ts:167-221`](../../../app/src/modules/beneficiaries/import/beneficiary-import.validator.ts#L167)).

Límites ([`import-template.ts:51-68`](../../../app/src/modules/beneficiaries/import/import-template.ts#L51)): 2 MiB comprimido; 1000 filas de datos; 256 entradas ZIP; 8 MiB descomprimidos; 50 columnas; 100000 celdas; 100000 textos compartidos; 32767 caracteres por celda; 64 atributos y 64 niveles XML ([`xml-scanner.ts:24-30`](../../../app/src/modules/beneficiaries/import/xml-scanner.ts#L24)). Se rechazan macros, partes repetidas, hoja externa, rutas fuera de `xl/worksheets/`, DOCTYPE y caracteres no XML.

## Flujos de excepción

| HTTP      | Mensaje                                                                                                                                                                    | Condición                                                                                           | Origen                                                                                                                                                                                 |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400       | `An XLSX file is required in the "file" field.`                                                                                                                            | sin archivo                                                                                         | [`beneficiary-import.controller.ts:135-139`](../../../app/src/modules/beneficiaries/beneficiary-import.controller.ts#L135)                                                             |
| 400       | `Only .xlsx workbooks are accepted.`                                                                                                                                       | extensión distinta                                                                                  | [`beneficiary-import.service.ts:112-114`](../../../app/src/modules/beneficiaries/beneficiary-import.service.ts#L112)                                                                   |
| 400       | `The file is empty.` / `The file is not a valid XLSX workbook.` / `The workbook ...` / `The first worksheet ...` / `A cell exceeds ...`                                    | libro inválido o fuera de límites                                                                   | [`xlsx-reader.ts:37-38`](../../../app/src/modules/beneficiaries/import/xlsx-reader.ts#L37), [`xlsx-reader.ts:82-94`](../../../app/src/modules/beneficiaries/import/xlsx-reader.ts#L82) |
| 400       | `Row 1 must contain the template headers.` / `The workbook has no data rows.` / `Column X has an unknown header.` / `The header "x" is repeated.` / `Missing headers: ...` | plantilla incorrecta                                                                                | [`beneficiary-import.validator.ts:61-126`](../../../app/src/modules/beneficiaries/import/beneficiary-import.validator.ts#L61)                                                          |
| 400       | error de multer                                                                                                                                                            | campo inesperado, más de un archivo o campos extra                                                  | [`beneficiary-import.controller.ts:90-92`](../../../app/src/modules/beneficiaries/beneficiary-import.controller.ts#L90)                                                                |
| 401 / 403 | —                                                                                                                                                                          | sesión / permiso / CSRF                                                                             | [`beneficiary-import.controller.ts:78`](../../../app/src/modules/beneficiaries/beneficiary-import.controller.ts#L78)                                                                   |
| 413       | `File too large`                                                                                                                                                           | más de 2 MiB                                                                                        | [`beneficiary-import.controller.ts:91`](../../../app/src/modules/beneficiaries/beneficiary-import.controller.ts#L91)                                                                   |
| 429       | `Too many uploads are being processed. Try again later.` con `Retry-After: 30`                                                                                             | 2 subidas en curso, o límite de tasa global                                                         | [`concurrency-limit.interceptor.ts:48-61`](../../../app/src/common/interceptors/concurrency-limit.interceptor.ts#L48)                                                                  |
| 500       | —                                                                                                                                                                          | fallo de infraestructura: la importación se detiene sin informe; las filas previas quedan guardadas | [`beneficiary-import.service.ts:102-105`](../../../app/src/modules/beneficiaries/beneficiary-import.service.ts#L102)                                                                   |

## Motivos de rechazo por fila

| `reason`             | Causa                                                                             |
| -------------------- | --------------------------------------------------------------------------------- |
| `INVALID_ROW`        | plantilla o esquema; semestre mayor que la duración                               |
| `DUPLICATE_IN_FILE`  | documento o correo (sin mayúsculas) ya usado por una fila válida anterior         |
| `ALREADY_REGISTERED` | documento registrado en cualquier IES                                             |
| `EMAIL_IN_USE`       | correo ya usado por una cuenta                                                    |
| `NOT_FOUND`          | IES o programa inexistente, fuera de alcance, programa inactivo o IES sin esquema |

## Postcondiciones

Revisión: ninguna escritura ni auditoría. Importación: cada fila queda importada o rechazada, salvo interrupción por infraestructura.

## Contrato de API

Ambas rutas: cabeceras `Authorization: Bearer <token>`, `X-CSRF-Token`, `Content-Type: multipart/form-data`; cookies CSRF; sin parámetros de ruta ni query; cuerpo con el archivo `file` (no usa esquema Zod).

### POST /api/v1/beneficiaries/import/validate

Respuesta `200`: `{totalRows, validRows, rejectedRows, rejected:[{row, reason, errors:[{field|null, message}]}]}`. Códigos: 200, 400, 401, 403, 413, 429.

```bash
curl -X POST "<base>/api/v1/beneficiaries/import/validate" -H "Authorization: Bearer <token>" -H "X-CSRF-Token: <csrf>" -b "<cookies>" -F "file=@lista.xlsx"
```

```json
{
  "totalRows": 2,
  "validRows": 1,
  "rejectedRows": 1,
  "rejected": [
    {
      "row": 3,
      "reason": "ALREADY_REGISTERED",
      "errors": [
        {
          "field": "documentNumber",
          "message": "A beneficiary with this document number is already registered."
        }
      ]
    }
  ]
}
```

### POST /api/v1/beneficiaries/import

Misma solicitud. Respuesta `200` (también si todas las filas se rechazan): `{totalRows, validRows, importedRows, rejectedRows, imported:[{row,id}], rejected:[...]}`. `validRows` cuenta las filas que pasaron la plantilla, **no** las importadas; en la revisión significa las que se registrarían ([`beneficiary.mapper.ts:50-74`](../../../app/src/modules/beneficiaries/mapper/beneficiary.mapper.ts#L50)). Códigos: 200, 400, 401, 403, 413, 429.

```json
{
  "totalRows": 2,
  "validRows": 2,
  "importedRows": 1,
  "rejectedRows": 1,
  "imported": [{ "row": 2, "id": "b-demo" }],
  "rejected": [
    {
      "row": 3,
      "reason": "EMAIL_IN_USE",
      "errors": [
        {
          "field": "email",
          "message": "An account with this email is already registered."
        }
      ]
    }
  ]
}
```

## Reglas de negocio

| ID         | Regla                                                                               | Código                                                                                                                                                                                                                                  |
| ---------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BR-BEN-027 | Límites de archivo y filas                                                          | [`import-template.ts:51-68`](../../../app/src/modules/beneficiaries/import/import-template.ts#L51)                                                                                                                                      |
| BR-BEN-028 | El libro es entrada no confiable: sin macros, enlaces externos, fórmulas ni DOCTYPE | [`xlsx-reader.ts:52-58`](../../../app/src/modules/beneficiaries/import/xlsx-reader.ts#L52), [`xml-scanner.ts:92-96`](../../../app/src/modules/beneficiaries/import/xml-scanner.ts#L92)                                                  |
| BR-BEN-029 | Cabeceras en la fila 1, `sex` opcional                                              | [`beneficiary-import.validator.ts:104-128`](../../../app/src/modules/beneficiaries/import/beneficiary-import.validator.ts#L104)                                                                                                         |
| BR-BEN-030 | Tipos de celda estrictos                                                            | [`beneficiary-import.validator.ts:167-221`](../../../app/src/modules/beneficiaries/import/beneficiary-import.validator.ts#L167)                                                                                                         |
| BR-BEN-031 | Gana la primera fila válida de cada documento y correo                              | [`beneficiary-import.validator.ts:234-262`](../../../app/src/modules/beneficiaries/import/beneficiary-import.validator.ts#L234)                                                                                                         |
| BR-BEN-032 | Cada fila es independiente; la infraestructura detiene todo                         | [`beneficiary-import.service.ts:49-69`](../../../app/src/modules/beneficiaries/beneficiary-import.service.ts#L49), [`beneficiary-import.service.ts:131-165`](../../../app/src/modules/beneficiaries/beneficiary-import.service.ts#L131) |
| BR-BEN-033 | La revisión no escribe y no garantiza el resultado posterior                        | [`beneficiary-import.service.ts:72-93`](../../../app/src/modules/beneficiaries/beneficiary-import.service.ts#L72)                                                                                                                       |
| BR-BEN-034 | Máximo 2 revisiones o importaciones simultáneas por instancia                       | [`import-template.ts:78-81`](../../../app/src/modules/beneficiaries/import/import-template.ts#L78), [`beneficiary-import.controller.ts:59`](../../../app/src/modules/beneficiaries/beneficiary-import.controller.ts#L59)                |

## Componentes involucrados

[`beneficiary-import.controller.ts`](../../../app/src/modules/beneficiaries/beneficiary-import.controller.ts), [`beneficiary-import.service.ts`](../../../app/src/modules/beneficiaries/beneficiary-import.service.ts), [`beneficiary-import.validator.ts`](../../../app/src/modules/beneficiaries/import/beneficiary-import.validator.ts), [`import-template.ts`](../../../app/src/modules/beneficiaries/import/import-template.ts), [`xlsx-reader.ts`](../../../app/src/modules/beneficiaries/import/xlsx-reader.ts), [`xml-scanner.ts`](../../../app/src/modules/beneficiaries/import/xml-scanner.ts), [`beneficiaries.service.ts`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts), [`concurrency-limit.interceptor.ts`](../../../app/src/common/interceptors/concurrency-limit.interceptor.ts), [`beneficiary.mapper.ts`](../../../app/src/modules/beneficiaries/mapper/beneficiary.mapper.ts).

## Seguridad

Cadena común a las rutas del dominio: middleware CSRF (cabecera `X-CSRF-Token` más cookies, obligatorio en `POST`/`PATCH`, [`csrf.ts:34-64`](../../../app/src/config/csrf.ts#L34); las únicas exenciones son health y rutas de auth, [`app.setup.ts`](../../../app/src/app.setup.ts)) → autenticación Bearer con sesión → límite de tasa de 100 peticiones por segundo por usuario o IP ([`throttle.ts:7`](../../../app/src/config/throttle.ts#L7)) → permiso (`@RequirePermission`, denegación por defecto) → validación Zod (`StandardSchemaValidationPipe`, [`app.setup.ts`](../../../app/src/app.setup.ts)) → alcance (`ScopeService`, [`scope.service.ts`](../../../app/src/modules/auth/services/scope.service.ts)) en el servicio.
El archivo no se escribe en disco. Los mensajes de formato no incluyen contenido del archivo. La revisión permite sondear hasta 1000 documentos o correos por petición sin auditoría (F-BEN-001). El límite de concurrencia es por proceso y no por usuario (F-BEN-015). No se audita la importación como evento; solo cada alta.

## Persistencia

La de cada [registro](registration.md). Sin tabla de trabajos de importación ni clave de idempotencia. Procesamiento síncrono y secuencial dentro de la petición.

## Diagramas

```mermaid
flowchart LR
  A["ADMIN"] --> V(["UC-048 Revisar libro"])
  O["IES_OPERATOR"] --> V
  A --> I(["UC-049 Importar"])
  O --> I
  I -.-> R(["UC-040 Registrar"])
```

```mermaid
sequenceDiagram
  actor U as Usuario
  participant C as ImportController
  participant I as ImportService
  participant S as BeneficiariesService
  U->>C: POST import con archivo
  C->>I: importWorkbook
  I->>I: leer y validar libro
  loop cada fila valida
    I->>S: create
    S-->>I: beneficiario o rechazo
  end
  I-->>C: resultado
  C-->>U: 200 informe
```

```mermaid
flowchart TD
  A["Subida"] --> B{"Permiso libre?"}
  B -- no --> E429["429"]
  B -- sí --> C{"Archivo y plantilla válidos?"}
  C -- no --> E400["400 o 413"]
  C -- sí --> D["Procesar fila"]
  D --> F{"Resultado"}
  F -- negocio --> R["Anotar rechazo"]
  F -- ok --> O["Anotar importada"]
  F -- infraestructura --> X["Abortar con 500"]
  R --> D
  O --> D
  D -- fin --> Z["200 informe"]
```

## Pruebas

- Existentes: `beneficiary-import.service.spec.ts`, `import/beneficiary-import.validator.spec.ts`, `import/xlsx-reader.spec.ts`, `import/xlsx-reader.hardening.spec.ts`, `import/xml-scanner.spec.ts`, `beneficiaries.e2e-spec.ts` (HTTP, 413, 429), `concurrency-limit.interceptor.spec.ts`.
- Datos: `test/fixtures/beneficiaries/generate_fixtures.py` (openpyxl) y `generate_excel_fixtures.ps1` (Excel); `test/support/xlsx-builder.ts`.
- No cubiertos: importación de 1000 filas contra PostgreSQL, importación por HTTP con DAO Prisma, `EMAIL_IN_USE` por fila en e2e, multer con campo extra.
- Recomendados: integración de importación completa y con fallo a mitad.

## Trazabilidad

| Comportamiento      | Archivo                                                                                                                       | Clase o función      | Evidencia     |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------- | ------------- |
| Permisos de subida  | [`concurrency-limit.interceptor.ts:42-75`](../../../app/src/common/interceptors/concurrency-limit.interceptor.ts#L42)         | `intercept`          | e2e           |
| Lectura segura      | [`xlsx-reader.ts:59-80`](../../../app/src/modules/beneficiaries/import/xlsx-reader.ts#L59)                                    | `readFirstWorksheet` | unitaria      |
| Validación de filas | [`beneficiary-import.validator.ts:57-101`](../../../app/src/modules/beneficiaries/import/beneficiary-import.validator.ts#L57) | `validateWorksheet`  | unitaria      |
| Importación         | [`beneficiary-import.service.ts:49-69`](../../../app/src/modules/beneficiaries/beneficiary-import.service.ts#L49)             | `importWorkbook`     | unitaria, e2e |
