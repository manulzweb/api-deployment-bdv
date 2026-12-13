# HU-006: Registro y administración de beneficiarios

## 1. Información general

| Propiedad            | Valor                                  |
| -------------------- | -------------------------------------- |
| Proyecto             | Beca de tu Vida                        |
| Historia de usuario  | BDV-006                                |
| Product Backlog Item | 2043                                   |
| Desarrolladora       | Valery Avila                           |
| Rama                 | feature/hu-06-beneficiary-integrations |
| Estado               | En progreso (parcial, con bloqueos)    |
| Última actualización | 13 de diciembre de 2026                |

## 2. Objetivo

Registrar y administrar los beneficiarios del programa: alta individual y masiva, consulta, edición, cambio de estado, alcance por IES y bitácora.

## 3. Arquitectura del módulo

| Componente                                 | Responsabilidad                                                                                   |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `beneficiaries.controller.ts`              | HTTP, permiso `students:manage`, Swagger; pasa el usuario autenticado y aplica el mapper.         |
| `beneficiaries.service.ts`                 | Alcance por IES, IES y programa del alta, documento único, transiciones, transacción y auditoría. |
| `beneficiary-import.service.ts`            | Carga masiva: lee y valida el libro y registra cada fila con `BeneficiariesService.create`.       |
| `beneficiary-import.controller.ts`         | Ruta propuesta de carga masiva. **No registrada** en `BeneficiariesModule` hasta su aprobación.   |
| `beneficiary.errors.ts`                    | `DuplicateDocumentNumberException` (409 estándar) para distinguir el documento duplicado.         |
| `beneficiaries.types.ts`                   | Entidad `Beneficiary` (con `iesId` resuelto por la capa de datos) y tipos de la importación.      |
| `dao/beneficiary.dao.ts`                   | DAO abstracto. Hoy se enlaza `PendingBeneficiaryDao`, que responde `501`.                         |
| `mapper/beneficiary.mapper.ts`             | Entidad → respuesta, página → listado e importación → informe.                                    |
| `rules/status-transitions.ts`              | Transiciones de la sección 5.1 del diseño funcional.                                              |
| `ies-directory.ts`, `program-directory.ts` | Puertos: IES (servicio público de HU-01) y programas (pendiente, `501`).                          |
| `import/`                                  | Lectura segura del XLSX (`xlsx-reader.ts`, `xml-scanner.ts`) y validación de filas.               |
| `schemas/`, `dto/`                         | Contratos Zod y tipos inferidos.                                                                  |

## 4. Rutas

| Método | Ruta                               | Estado                                                                                                                                                                                                                                                      |
| ------ | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/api/v1/beneficiaries`            | Reglas implementadas; persistencia pendiente (`501`).                                                                                                                                                                                                       |
| GET    | `/api/v1/beneficiaries`            | Alcance implementado; persistencia pendiente (`501`).                                                                                                                                                                                                       |
| GET    | `/api/v1/beneficiaries/:id`        | Reglas implementadas; persistencia pendiente (`501`).                                                                                                                                                                                                       |
| PATCH  | `/api/v1/beneficiaries/:id`        | Reglas implementadas; persistencia pendiente (`501`).                                                                                                                                                                                                       |
| PATCH  | `/api/v1/beneficiaries/:id/status` | Reglas implementadas; persistencia pendiente (`501`).                                                                                                                                                                                                       |
| POST   | `/api/v1/beneficiaries/import`     | **Contrato propuesto, no publicado**: el controlador existe pero el módulo no lo registra, así que la ruta no se sirve ni aparece en `docs/openapi.json`. Publicarla = añadir `BeneficiaryImportController` a `controllers` del módulo y regenerar OpenAPI. |

Todas exigen sesión (`401`) y `students:manage` (`403`).

### 4.1 Alta

Campos: `fullName` (1-150), `documentNumber` (1-30), `email` (correo válido, máximo 254 caracteres), `phone` (7-15 dígitos, `+` opcional), `originSchool` (1-200), `iesId`, `programId`, `currentSemester` (≥ 1), `admissionDate` (`YYYY-MM-DD`), `cohortYear` (1900-9999). Campos desconocidos: `400`.

Reglas: la IES debe estar en el alcance del usuario (`404` si no), existir (`404`) y contener el programa (`404`); el documento no puede estar registrado en ninguna IES (`409`, también si dos altas compiten). El beneficiario empieza en `ACTIVE`.

### 4.2 Edición

Campos editables: `fullName`, `email` (máximo 254), `phone`, `originSchool`, `admissionDate`. Al menos uno. Programa y semestre no se editan: el diseño funcional (F3, paso 4) los menciona, pero falta la regla de negocio.

### 4.3 Listado

Parámetros `search`, `iesId`, `programId`, `status`, `cohortYear`, `page` (1) y `limit` (20, máximo 100). El alcance del usuario prevalece: un operador que filtra por otra IES recibe una página vacía.

### 4.4 Cambio de estado

Campos `status`, `reason` (1-500) y `effectiveDate`. Transiciones (sección 5.1): `ACTIVE` → `DEFERRED`, `SUSPENDED`, `GRADUATED`, `WITHDRAWN`; `DEFERRED` → `ACTIVE`; `SUSPENDED` → `ACTIVE`, `BENEFIT_LOST`; `GRADUATED` → `CONDONED`. `WITHDRAWN` y `CONDONED` son finales. Otra transición: `409`. Si otra petición cambió el estado entre la lectura y la escritura: `409`.

Provisional: `BENEFIT_LOST` no tiene reversión hasta que se decida a qué estado vuelve (el diseño dice que la Secretaría puede revertirlo); pedir el mismo estado responde `409` hasta que se confirme la política; `effectiveDate` futura no tiene un efecto definido.

### 4.5 Carga masiva (contrato propuesto)

Contrato completo para revisión del equipo y del frontend. **No aprobado ni publicado.**

- **Ruta:** `POST /api/v1/beneficiaries/import`.
- **Autenticación y permiso:** JWT válido con sesión activa (`Authorization: Bearer`) y `students:manage` (ADMIN e IES_OPERATOR). El operador solo puede registrar filas de su IES.
- **Cuerpo:** `multipart/form-data` con un único campo de archivo `file`; no se admiten otros campos.
- **Formato y límites:** extensión `.xlsx` (el tipo MIME no se tiene en cuenta), máximo 2 MiB, primera hoja, fila 1 con las cabeceras y como máximo 1000 filas de datos. Además: 50 columnas, 100 000 celdas, 100 000 textos, 32 767 caracteres por celda, 8 MiB descomprimidos, 256 partes del ZIP y 64 atributos por elemento XML. Se rechazan las macros, las fórmulas, los vínculos externos y las DTD.
- **Cabeceras obligatorias (exactas, en cualquier orden, sin repetir ni añadir otras):** `fullName`, `documentNumber`, `email`, `phone`, `originSchool`, `iesId`, `programId`, `currentSemester`, `admissionDate`, `cohortYear`.
- **Tipos de celda aceptados:**
  - Columnas de texto (`fullName`, `documentNumber`, `email`, `phone`, `originSchool`, `iesId`, `programId`): solo celdas de texto. Un número se rechaza, porque pierde los ceros a la izquierda.
  - `currentSemester` y `cohortYear`: número entero o texto con solo dígitos.
  - `admissionDate`: texto `YYYY-MM-DD` o celda de fecha de Excel sin hora (sistemas 1900 y 1904).
  - Fórmulas, errores, booleanos y otros tipos: fila rechazada.
- **Validación de cada fila:** las mismas reglas del alta individual (`createBeneficiarySchema`, correo de 254 como máximo).
- **Duplicados:** dentro del libro, el primer documento válido gana y los siguientes se rechazan con `DUPLICATE_IN_FILE`. Un documento ya registrado en cualquier IES se rechaza con `ALREADY_REGISTERED`.
- **Respuesta `200`:**
  ```json
  {
    "totalRows": 3,
    "validRows": 2,
    "importedRows": 1,
    "rejectedRows": 2,
    "imported": [{ "row": 2, "id": "uuid" }],
    "rejected": [
      {
        "row": 3,
        "reason": "INVALID_ROW",
        "errors": [{ "field": "email", "message": "Invalid email address" }]
      },
      {
        "row": 4,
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
  `row` es el número de fila que muestra Excel. `validRows` cuenta las filas que pasaron la validación del libro; `importedRows`, las que realmente se guardaron. Siempre se cumple `totalRows = importedRows + rejectedRows`. Motivos posibles: `INVALID_ROW`, `DUPLICATE_IN_FILE`, `ALREADY_REGISTERED` y `NOT_FOUND` (IES o programa inexistente, o fuera del alcance). Los mensajes no repiten datos personales.
- **Errores (cuerpos verificados en e2e):**

  | Código | Cuándo                                                                                             | Cuerpo                                                                                     |
  | ------ | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
  | 400    | Sin archivo, extensión distinta de `.xlsx`, libro dañado o que incumple la plantilla o sus límites | `{ message: string, error: "Bad Request", statusCode: 400 }` (un solo texto, no una lista) |
  | 401    | Sin sesión válida                                                                                  | `{ message, statusCode: 401, errorCode }`                                                  |
  | 403    | Rol sin `students:manage`                                                                          | `{ message, statusCode: 403 }`                                                             |
  | 413    | Archivo de más de 2 MiB                                                                            | `{ message, error: "Payload Too Large", statusCode: 413 }`                                 |
  | 501    | Persistencia o consulta de programas aún no disponibles                                            | `{ message, error: "Not Implemented", statusCode: 501 }`                                   |

  Cualquier otro error (otro conflicto, una falla de base de datos) también detiene la importación con su propio código.

- **Fallo parcial de infraestructura (comportamiento actual, pendiente de decisión):** las filas se registran una a una, cada una en su propia transacción. Si la infraestructura falla en la fila _n_, las filas anteriores quedan guardadas y auditadas, las siguientes no se procesan y el cliente solo recibe el error. Reintentar el mismo archivo es seguro: el documento es único en todas las IES, así que las filas ya guardadas vuelven como `ALREADY_REGISTERED` y no se duplican. **Propuesta por aprobar:** responder `200` con `"completed": false`, la lista `unprocessed: [{ row }]` y `failure: { statusCode, message }` genérico, de modo que el frontend muestre lo importado, lo rechazado y lo que falta, y ofrezca reintentar solo lo pendiente. No requiere infraestructura de idempotencia nueva.

## 5. Seguridad del archivo

- Tamaño comprobado por multer y otra vez en el lector; el archivo vive en memoria y nunca se guarda en disco.
- El nombre y el tipo MIME no se confían: se exige la extensión `.xlsx` y la estructura real del ZIP.
- Descompresión con `fflate` 0.8.2 en trozos de 4 KiB y límite de 8 MiB de bytes inflados reales.
- Solo se leen `xl/workbook.xml`, sus relaciones, `xl/sharedStrings.xml` y `xl/worksheets/*.xml`; se rechazan partes repetidas o truncadas, macros, hojas enlazadas externamente y rutas fuera de `xl/worksheets/`.
- XML bien formado y sin DTD: etiquetas equilibradas, atributos únicos y entre comillas, solo las cinco entidades predefinidas.
- Filas y celdas en orden, sin repetir, con referencias coherentes; máximo 50 columnas, 100 000 celdas, 100 000 textos y 32 767 caracteres por celda.
- Fórmulas, celdas de error y tipos no admitidos se rechazan; los textos conservan los ceros a la izquierda.
- Los mensajes de error no incluyen datos personales ni detalles del analizador.

Medido (13/12/2026, un hilo): 1000 filas válidas, entre 270 y 450 ms de CPU; 8 MiB de textos, entre 140 y 240 ms; 49 000 celdas vacías, entre 65 y 170 ms. Antes del límite de 64 atributos por elemento, una sola etiqueta con 300 000 atributos (578 KB comprimidos) costaba entre 1,0 y 1,4 s y unos 50 MiB; ahora se rechaza al llegar al atributo 65. El análisis es síncrono: bloquea el hilo de eventos mientras dura y la memoria pico por carga ronda las decenas de MiB (2 MiB del archivo en memoria, hasta 8 MiB descomprimidos y su texto en UTF-16). Varias cargas simultáneas suman CPU y memoria; el `ThrottlerGuard` global limita la frecuencia, pero no la concurrencia. Sin un límite de cargas simultáneas o un hilo de trabajo no se recomienda para producción.

Limitaciones conocidas: `fflate` no verifica el CRC de las partes (el CRC solo detecta corrupción accidental: quien manipule el archivo puede recalcularlo; un deflate dañado ya se rechaza); los espacios de nombres XML se comparan por nombre local, sin comprobar la URI, así que una parte con la estructura correcta en otro espacio de nombres se leería igual (sin impacto de seguridad); las entradas con descriptor de datos se delimitan buscando su firma, así que un libro válido podría rechazarse (nunca aceptarse con datos de otra parte). No se probó con archivos guardados por Microsoft Excel ni por LibreOffice: los fixtures reales los genera openpyxl y el empaquetado con descriptores imita a LibreOffice. Por eso la carga no se declara lista para producción.

## 6. Auditoría

El servicio registra `CREATE`, `UPDATE` y `STATUS_CHANGE` con el puerto `AuditLogger`, dentro de `TransactionRunner.run`. Hoy `CommonModule` enlaza `InMemoryTransactionRunner` (sin atomicidad real) y `NoopAuditLogger` (descarta las entradas): **no hay transacción real ni bitácora persistente** para beneficiarios.

- **Alta:** solo el contexto académico (id, IES, programa, semestre, fecha de ingreso, cohorte y estado).
- **Edición:** el valor anterior y el nuevo de los campos cambiados. Pueden aparecer `fullName`, `email` y `phone` (datos personales), además de `originSchool` y `admissionDate`. La política del repositorio (HU-24: `specs/features/audit-log/spec.md` y `specs/security.md`) exige guardar el valor anterior y el nuevo, y solo sanea credenciales y tokens (`sanitize-audit-value.ts`), así que no hay una regla de datos personales que aplicar. **Decisión pendiente del responsable de HU-24.**
- **Cambio de estado:** el estado anterior y el nuevo, la fecha efectiva y el motivo.
- **Carga masiva:** una entrada `CREATE` por fila registrada.
- `AuditEntry` no tiene `studentId`, que usa el historial del estudiante.

## 7. Pruebas (13/12/2026)

| Componente                              | Pruebas |
| --------------------------------------- | ------: |
| Esquemas (8 archivos)                   |      71 |
| Controlador                             |       2 |
| Servicio                                |      30 |
| Servicio de importación                 |      11 |
| Mapper                                  |      13 |
| Transiciones de estado                  |      60 |
| Escáner XML                             |      27 |
| Lector XLSX (formato)                   |      20 |
| Lector XLSX (endurecimiento y openpyxl) |      39 |
| Validación de filas                     |      34 |
| E2E                                     |      30 |
| **Total del módulo**                    | **337** |

Proyecto completo: 411 pruebas unitarias y 48 e2e, todas en verde. `npm run test:integration` falla por tiempo agotado (tres intentos): el `npm ci` dentro de la imagen Docker no llega al registro npm (`ECONNRESET`), un problema de red del entorno. Esa prueba no cubre la persistencia de beneficiarios, que no existe todavía.

## 8. Pendiente

- DAO Prisma por esquema de IES, transacciones reales y consultas globales (infraestructura compartida).
- Interfaz pública de programas académicos.
- Adaptador persistente de `AuditLogger` y `studentId` en el puerto (bitácora, HU-24).
- Cuenta del estudiante, modelo de calificación, riesgo inicial y efectos en fichas.
- Aprobación del endpoint de carga masiva y decisiones de estados.

## 9. Historial

- 10/12/2026: contrato inicial de alta, esquemas Zod, Swagger y 42 pruebas.
- 11/12/2026: edición, consulta, listado y cambio de estado; 88 pruebas del módulo.
- 13/12/2026 (iteración 1): entidad, DAO abstracto, mapper, alcance por IES, transiciones, auditoría en el servicio y lectura del XLSX.
- 13/12/2026 (iteración 2): correo de 254 caracteres, lector XLSX endurecido, caso de uso y ruta propuesta de carga masiva, auditoría sin datos personales en el alta y control de estado concurrente.
- 13/12/2026 (iteración 3): clasificación precisa del documento duplicado en la importación, ruta de importación sin publicar, esquemas de error verificados en e2e, límite de atributos XML, mediciones de CPU y memoria, y decisiones pendientes documentadas.
