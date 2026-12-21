# Carga masiva de beneficiarios (HU-06)

Detalle de `POST /api/v1/beneficiaries/import`. Las reglas generales de HU-06 están en [spec.md](spec.md).

## Contrato

- **Ruta:** `POST /api/v1/beneficiaries/import`.
- **Autenticación y permiso:** JWT válido con sesión activa (`Authorization: Bearer`) y `students:manage` (ADMIN e IES_OPERATOR). El operador solo puede registrar filas de su IES.
- **Cuerpo:** `multipart/form-data` con un único campo de archivo `file`; no se admiten otros campos.
- **Cargas simultáneas:** cada instancia del servidor atiende a la vez como máximo 2 cargas, sumando `POST /beneficiaries/import/validate` y `POST /beneficiaries/import`. Una tercera recibe `429` con `Retry-After: 30` antes de leer el archivo: no hay cola. El límite se comprueba después de la autenticación y del permiso, así que una petición sin sesión no ocupa un turno. Se libera al terminar la petición, también si falla, si el cliente se desconecta durante la subida o si el código lanza una excepción. Es por instancia: con _N_ instancias el total es _N_ × 2. Las demás rutas no se ven afectadas. Los valores salen de la medición de abajo; no son umbrales oficiales.
- **Formato y límites:** extensión `.xlsx` (el tipo MIME no se tiene en cuenta), máximo 2 MiB, primera hoja, fila 1 con las cabeceras y como máximo 1000 filas de datos. Además: 50 columnas, 100 000 celdas, 100 000 textos, 32 767 caracteres por celda, 8 MiB descomprimidos, 256 partes del ZIP, 64 atributos por elemento XML y 64 niveles de anidamiento. Se rechazan las macros, las fórmulas, los vínculos externos, las DTD y los caracteres que no admite XML 1.0 (NUL y otros controles, sustitutos sueltos, U+FFFE y U+FFFF), también como referencia numérica.
- **Cabeceras obligatorias (exactas, en cualquier orden, sin repetir ni añadir otras):** `fullName`, `documentNumber`, `email`, `phone`, `originSchool`, `iesId`, `programId`, `currentSemester`, `admissionDate`, `cohortYear`.
- **Cabecera opcional:** `sex` (`FEMALE`, `MALE`, `OTHER` o `NOT_REPORTED`). Si la columna falta o la celda está vacía, vale `NOT_REPORTED`.
- **Tipos de celda aceptados:**
  - Columnas de texto (`fullName`, `documentNumber`, `email`, `phone`, `sex`, `originSchool`, `iesId`, `programId`): solo celdas de texto. Un número se rechaza, porque pierde los ceros a la izquierda.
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
  `row` es el número de fila que muestra Excel. `validRows` cuenta las filas que pasaron la validación del libro; `importedRows`, las que realmente se guardaron. Siempre se cumple `totalRows = importedRows + rejectedRows`. Motivos posibles: `INVALID_ROW`, `DUPLICATE_IN_FILE`, `ALREADY_REGISTERED`, `EMAIL_IN_USE` (el correo ya tiene una cuenta) y `NOT_FOUND` (IES o programa inexistente, o fuera del alcance). Los mensajes no repiten datos personales.
- **Errores (cuerpos verificados en e2e):**

  | Código | Cuándo                                                                                             | Cuerpo                                                                                     |
  | ------ | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
  | 400    | Sin archivo, extensión distinta de `.xlsx`, libro dañado o que incumple la plantilla o sus límites | `{ message: string, error: "Bad Request", statusCode: 400 }` (un solo texto, no una lista) |
  | 401    | Sin sesión válida                                                                                  | `{ message, statusCode: 401, errorCode }`                                                  |
  | 403    | Rol sin `students:manage`                                                                          | `{ message, statusCode: 403 }`                                                             |
  | 413    | Archivo de más de 2 MiB                                                                            | `{ message, error: "Payload Too Large", statusCode: 413 }`                                 |
  | 429    | Ya hay 2 cargas en curso en la instancia (validación o importación); el archivo no se lee          | `{ message, error: "Too Many Requests", statusCode: 429 }` y cabecera `Retry-After: 30`    |

  Cualquier otro error (otro conflicto, una falla de base de datos) también detiene la importación con su propio código.

- **Fallo parcial de infraestructura (comportamiento actual):** las filas se registran una a una, cada una en su propia transacción. Si la infraestructura falla en la fila _n_, las filas anteriores quedan guardadas y auditadas, las siguientes no se procesan y el cliente solo recibe el error. Reintentar el mismo archivo es seguro: el documento es único en todas las IES, así que las filas ya guardadas vuelven como `ALREADY_REGISTERED` y no se duplican beneficiarios, índices, cuentas, historial, bitácora ni invitaciones (probado: fallo en la fila 3, reintento y segundo reintento por respuesta perdida). La propuesta de respuesta para este caso está en la sección siguiente.

## Importación incompleta (propuesta, pendiente de aprobación del Product Owner)

El contrato vigente no cambia hasta que se apruebe. Se propone que un fallo de infraestructura durante la importación responda `200` con un informe que diga qué quedó guardado y qué falta, en lugar de solo el error.

**Campos nuevos** (los actuales se mantienen):

| Campo         | Tipo                                | Significado                                                                                                    |
| ------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `completed`   | boolean                             | `true` si se procesaron todas las filas; `false` si la importación se detuvo.                                  |
| `unprocessed` | `[{ row }]`                         | Filas válidas que no se intentaron guardar. Vacía si `completed` es `true`.                                    |
| `uncertain`   | `[{ row }]`                         | Fila cuya transacción falló sin saber si se confirmó (corte de conexión durante el `COMMIT`). Como máximo una. |
| `failure`     | `{ statusCode, message }` o ausente | Causa genérica, sin detalles internos ni datos personales. Ausente si `completed` es `true`.                   |

**Invariantes:**

- `totalRows = importedRows + rejectedRows + unprocessed.length + uncertain.length`.
- `importedRows = imported.length` y `rejectedRows = rejected.length`.
- `rejected` solo contiene rechazos de negocio (`INVALID_ROW`, `DUPLICATE_IN_FILE`, `ALREADY_REGISTERED`, `EMAIL_IN_USE`, `NOT_FOUND`); un fallo de infraestructura nunca se informa como rechazo.
- `completed = true` implica `unprocessed = []`, `uncertain = []` y sin `failure`.

**Ejemplo** (libro de 5 filas; la conexión con la base de datos se corta durante el `COMMIT` de la fila 4, así que no se sabe si se guardó, y la fila 6 ya no se intenta):

```json
{
  "completed": false,
  "totalRows": 5,
  "validRows": 4,
  "importedRows": 2,
  "rejectedRows": 1,
  "imported": [
    { "row": 2, "id": "uuid-1" },
    { "row": 3, "id": "uuid-2" }
  ],
  "rejected": [{ "row": 5, "reason": "INVALID_ROW", "errors": [] }],
  "uncertain": [{ "row": 4 }],
  "unprocessed": [{ "row": 6 }],
  "failure": {
    "statusCode": 503,
    "message": "The import stopped before the end."
  }
}
```

**Casos que no cubre una respuesta:** si se pierde la conexión con el cliente o el servidor se reinicia, no llega ningún informe. Por eso la estrategia de reintento no depende de la respuesta:

1. El cliente vuelve a enviar el mismo archivo.
2. Las filas ya guardadas vuelven como `ALREADY_REGISTERED` (documento único en todas las IES), así que no se duplican beneficiarios, cuentas, historial, bitácora ni invitaciones. La fila incierta se resuelve sola: si se confirmó, vuelve como `ALREADY_REGISTERED`; si no, se guarda.
3. El frontend muestra como «ya registradas» las filas `ALREADY_REGISTERED` de un reintento, sin tratarlas como error.

No hace falta una clave de idempotencia ni otra infraestructura. Límite: una fila rechazada por `ALREADY_REGISTERED` en un reintento no distingue entre «la guardó el intento anterior» y «ya existía antes»; distinguirlo exigiría guardar el lote de importación, lo que necesita una migración y queda fuera de esta propuesta.

**Pruebas que acompañarían la implementación:** fallo en la fila _n_ con conteos e invariantes; fallo en el `COMMIT` informado como incierto; reintento sin duplicados (ya cubierto hoy); `completed = true` en el caso normal; esquema Zod y OpenAPI del informe nuevo.

## Seguridad del archivo

- Tamaño comprobado por multer y otra vez en el lector; el archivo vive en memoria y nunca se guarda en disco.
- El nombre y el tipo MIME no se confían: se exige la extensión `.xlsx` y la estructura real del ZIP.
- Descompresión con `fflate` 0.8.2 en trozos de 4 KiB y límite de 8 MiB de bytes inflados reales.
- Solo se leen `xl/workbook.xml`, sus relaciones, `xl/sharedStrings.xml` y `xl/worksheets/*.xml`; se rechazan partes repetidas o truncadas, macros, hojas enlazadas externamente y rutas fuera de `xl/worksheets/`.
- XML bien formado y sin DTD: etiquetas equilibradas, atributos únicos y entre comillas, solo las cinco entidades predefinidas, como máximo 64 niveles de anidamiento y solo caracteres válidos en XML 1.0. Un NUL llegaría a PostgreSQL, que no lo guarda en un texto, y cortaría la importación con un error del servidor.
- El sistema de fechas se lee solo del `workbookPr` de `<workbook>`: Excel escribe además `x15:workbookPr` en `extLst`, con el mismo nombre local. Del mismo modo, la primera hoja se toma solo de `<workbook><sheets><sheet>`: un elemento `sheet` dentro de una extensión no la elige.
- En la hoja, `row` solo se acepta dentro de `sheetData`, `c` solo dentro de `row` y `v`, `t` y `f` solo cuentan dentro de una celda.
- Filas y celdas en orden, sin repetir, con referencias coherentes; máximo 50 columnas, 100 000 celdas, 100 000 textos y 32 767 caracteres por celda.
- Fórmulas, celdas de error y tipos no admitidos se rechazan; los textos conservan los ceros a la izquierda.
- Los mensajes de error no incluyen datos personales ni detalles del analizador.

Medido (13/12/2026, un hilo): 1000 filas válidas, entre 270 y 450 ms de CPU; 8 MiB de textos, entre 140 y 240 ms; 49 000 celdas vacías, entre 65 y 170 ms. Antes del límite de 64 atributos por elemento, una sola etiqueta con 300 000 atributos (578 KB comprimidos) costaba entre 1,0 y 1,4 s y unos 50 MiB; ahora se rechaza al llegar al atributo 65.

Medido otra vez el 18/12/2026 (equipo de desarrollo de 4 núcleos y 8 GiB, Node 25, lectura y validación del libro, mediana de 15 ejecuciones): 1000 filas de la plantilla, 142 ms (máximo 238 ms) y unos 51 MiB de memoria transitoria; 50 000 celdas numéricas, 232 ms (máximo 298 ms) y unos 55 MiB; textos de 32 000 caracteres, 83 ms. El análisis es síncrono: bloquea el hilo de eventos mientras dura. Con el límite de 2 cargas por instancia, el peor caso es de unos 0,6 s de bloqueo seguido y unos 110 MiB de memoria transitoria, más los 2 MiB de cada archivo; las demás peticiones esperan como mucho ese tiempo. `Retry-After: 30` cubre una importación de 1000 filas, que hace una transacción por fila: 1000 altas contra PostgreSQL tardaron unos 25 s en el mismo equipo (con otra carga en paralelo, así que es una cota alta).

Hilo de trabajo (evaluado, no implementado): moverlo a un `worker_threads` evitaría el bloqueo, pero exige copiar hasta 8 MiB por mensaje, un grupo de hilos con su propio límite de memoria y el manejo de sus caídas. Con el límite de concurrencia, el bloqueo queda acotado a menos de un segundo, así que no se justifica esa infraestructura ahora. Conviene revisarlo si se sube la capacidad o el tamaño máximo.

Limitaciones conocidas y su impacto:

- **CRC:** `fflate` no verifica el CRC de las partes. El CRC solo detecta corrupción accidental, porque quien manipula el archivo puede recalcularlo; un deflate dañado ya se rechaza. Una parte almacenada sin comprimir y dañada por accidente se leería tal cual, pero su contenido aún tiene que ser XML válido y cada fila pasa las reglas del alta. Sin impacto de seguridad: el CRC no protege contra un atacante.
- **Lectura secuencial del ZIP:** el lector recorre las cabeceras locales en orden y no consulta el directorio central, que es lo que usa Excel. Un archivo preparado a propósito podría mostrar en Excel unas filas e importar otras; una parte escondida con un nombre repetido se rechaza, pero una entrada metida dentro de otra no se detecta. **Impacto (bajo):** de integridad, no de ejecución ni de acceso. Requiere que alguien entregue el archivo preparado a un administrador o un operador y que este lo cargue. Las filas pasan igual todas las reglas, el alcance, la unicidad y la bitácora, que registra quién cargó. Mitigación disponible hoy: la validación previa informa `totalRows`, que no coincidiría con lo que se ve en Excel. Endurecimiento propuesto: comparar el directorio central con las cabeceras locales (mismos nombres y desplazamientos) y rechazar si difieren.
- **Espacios de nombres:** los elementos se comparan por nombre local, sin comprobar la URI. Es la misma clase de diferencia: una parte que declare un espacio de nombres ignorable (`mc:Ignorable`) con elementos `row` o `c` haría que Excel los ignore y el lector los lea. Impacto y mitigación iguales a los del punto anterior. Endurecimiento propuesto: resolver los prefijos y aceptar solo el espacio de nombres principal de SpreadsheetML.
- **Descriptor de datos:** las entradas con descriptor de datos se delimitan buscando su firma, así que un libro válido podría rechazarse si su contenido comprimido contiene esa firma, pero nunca aceptarse con datos de otra parte: una parte truncada falla al inflarse o se rechaza por incompleta.

Compatibilidad probada (18/12/2026): dos libros guardados por Microsoft Excel 16 mediante automatización COM, con datos sintéticos (`test/fixtures/beneficiaries/valid-excel-1900.xlsx` y `valid-excel-1904.xlsx`, generados con `generate_excel_fixtures.ps1`): textos compartidos, ceros a la izquierda, caracteres especiales (`Ñ`, tildes, comillas, `&`, `<`), fechas reales en los sistemas 1900 y 1904 y una fila vacía. Esa prueba encontró el error del sistema 1904 descrito arriba. Los fixtures de openpyxl siguen cubriendo los textos en línea. **No se probó con LibreOffice:** no está instalado en el equipo y no se instaló software sin autorización. El empaquetado con descriptores de datos que usa LibreOffice solo se imita en las pruebas.

## Coordinación con el frontend

Decisión vigente (opción A): cabeceras en inglés, IES por `iesId`, columna `sex` opcional. No se admiten alias ni un segundo contrato.

Ramas revisadas el 18/12/2026, sin modificar el repositorio del frontend:

- `develop` (local, `2e52a6d`): plantilla con cabeceras en inglés e `iesId`, sin `sex`. Compatible.
- `refactor/uiux` (local): cabeceras en inglés, `iesId` y `sex`. Compatible.
- `fix/performance` (copia `bdv-frontend-fix-performance.zip`, la que revisó ChatGPT): **no compatible.**
- `fix/beneficiary-import` (existe en el remoto): no revisada. Leerla exigía `git fetch`, que cambia las referencias del repositorio del frontend, y `gh` no está instalado. Hay que revisarla antes de integrar.

Cambios que necesita `fix/performance` (para su responsable):

1. `app/modules/students/constants/importTemplate.ts`: la fila 1 debe llevar los nombres técnicos (`fullName`, `documentNumber`, `email`, `phone`, `originSchool`, `iesId`, `programId`, `currentSemester`, `admissionDate`, `cohortYear` y, si se usa, `sex`), no las etiquetas en español de `IMPORT_FIELD_LABELS`. Las etiquetas pueden quedar como ayuda visual fuera de la fila 1 o en la interfaz. Hoy el backend rechaza el libro completo con `400`.
2. Cambiar `iesTaxId` («NIT de la IES») por `iesId`. El backend no resuelve la IES por NIT.
3. Agregar la columna opcional `sex` (`FEMALE`, `MALE`, `OTHER`, `NOT_REPORTED`; vacía vale `NOT_REPORTED`) y su etiqueta, como en `refactor/uiux`.
4. Regenerar `public/beneficiarios-plantilla.xlsx` y `public/beneficiarios-prueba.xlsx` con `scripts/generate-import-templates.mjs` y actualizar `importTemplate.test.ts`.
5. Tratar `429`: mostrar «Hay otras cargas en curso; inténtalo de nuevo en unos segundos» y esperar `Retry-After` antes de reintentar. Hoy `errorText` mostraría el mensaje técnico en inglés.
6. Sin cambios: motivos de rechazo (`INVALID_ROW`, `DUPLICATE_IN_FILE`, `ALREADY_REGISTERED`, `EMAIL_IN_USE`, `NOT_FOUND`), informes de validación (`totalRows`, `validRows`, `rejectedRows`, `rejected`) y de importación (`importedRows`, `imported`), `413` y estados de beneficiario.
