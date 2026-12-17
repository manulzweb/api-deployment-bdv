# Carga masiva de beneficiarios (HU-06)

Detalle de `POST /api/v1/beneficiaries/import`. Las reglas generales de HU-06 están en [spec.md](spec.md).

## Contrato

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
  `row` es el número de fila que muestra Excel. `validRows` cuenta las filas que pasaron la validación del libro; `importedRows`, las que realmente se guardaron. Siempre se cumple `totalRows = importedRows + rejectedRows`. Motivos posibles: `INVALID_ROW`, `DUPLICATE_IN_FILE`, `ALREADY_REGISTERED`, `EMAIL_IN_USE` (el correo ya tiene una cuenta) y `NOT_FOUND` (IES o programa inexistente, o fuera del alcance). Los mensajes no repiten datos personales.
- **Errores (cuerpos verificados en e2e):**

  | Código | Cuándo                                                                                             | Cuerpo                                                                                     |
  | ------ | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
  | 400    | Sin archivo, extensión distinta de `.xlsx`, libro dañado o que incumple la plantilla o sus límites | `{ message: string, error: "Bad Request", statusCode: 400 }` (un solo texto, no una lista) |
  | 401    | Sin sesión válida                                                                                  | `{ message, statusCode: 401, errorCode }`                                                  |
  | 403    | Rol sin `students:manage`                                                                          | `{ message, statusCode: 403 }`                                                             |
  | 413    | Archivo de más de 2 MiB                                                                            | `{ message, error: "Payload Too Large", statusCode: 413 }`                                 |

  Cualquier otro error (otro conflicto, una falla de base de datos) también detiene la importación con su propio código.

- **Fallo parcial de infraestructura (comportamiento actual, pendiente de decisión):** las filas se registran una a una, cada una en su propia transacción. Si la infraestructura falla en la fila _n_, las filas anteriores quedan guardadas y auditadas, las siguientes no se procesan y el cliente solo recibe el error. Reintentar el mismo archivo es seguro: el documento es único en todas las IES, así que las filas ya guardadas vuelven como `ALREADY_REGISTERED` y no se duplican. **Propuesta por aprobar:** responder `200` con `"completed": false`, la lista `unprocessed: [{ row }]` y `failure: { statusCode, message }` genérico, de modo que el frontend muestre lo importado, lo rechazado y lo que falta, y ofrezca reintentar solo lo pendiente. No requiere infraestructura de idempotencia nueva.

## Seguridad del archivo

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
