# Especificación de evidencias (HU-16, BDV-016)

Fuente: diseño funcional, F10 y secciones 7, 11 y 14.4.

## Requisitos

- `POST /api/v1/beneficiaries/:beneficiaryId/evidences` (`multipart/form-data`, permiso `evidence:upload`): un archivo asociado al estudiante y a un periodo académico, con tipo de evidencia y, opcionalmente, plan de condonación (`planId`), entrevista (`interviewId`), ficha de seguimiento (`trackingRecordId`) y evidencia anterior (`previousEvidenceId`).
- `GET …/evidences` (lista paginada, filtro `periodId`), `GET …/evidences/:evidenceId` y `GET …/evidences/:evidenceId/file` (descarga).
- `PATCH …/evidences/:evidenceId/review` (permiso `plan:approve`: administrador y supervisor): `ACCEPTED` o `REJECTED`, solo sobre una evidencia `PENDING`. El comentario es obligatorio para rechazar (`400` sin él) y opcional para aceptar.

## Reglas

- Formatos (14.2): PDF, Word (`.doc`, `.docx`), Excel (`.xls`, `.xlsx`), PNG, JPG y JPEG, de máximo 10 MiB (`413` si se pasa). La extensión, el tipo declarado y el contenido deben coincidir (`400` si no). El Excel se reincorporó el 21/12/2026.
- Contenido activo (`400`), revisado antes de guardar nada:
  - PDF: se rechazan `/JavaScript`, `/JS`, `/Launch`, `/EmbeddedFile(s)`, `/RichMedia`, `/XFA`, `/SubmitForm`, `/ImportData`, `/GoToE` y `/GoToR`, también escritos con escapes `#xx` o dentro de object streams comprimidos (se descomprimen hasta 32 MiB). Un object stream con otro filtro, dañado o que pasa del límite no se puede revisar y se rechaza. Un PDF cifrado se acepta (sus diccionarios no se cifran) salvo que tenga object streams.
  - `.docx`/`.xlsx`: ZIP con sus partes, sin macros (`vbaProject.bin`, `vbaData.xml`, tipo `macroEnabled`), objetos incrustados (`embeddings/`, `oleObject*.bin`), ActiveX, vínculos a otros libros, hojas de macros, documentos adjuntos (`aFChunk`), referencias externas que no sean hipervínculos (plantillas remotas) ni campos o fórmulas DDE. Las partes revisadas se descomprimen hasta 16 MiB cada una y 32 MiB en total.
  - `.doc`/`.xls`: archivo OLE con su stream principal (`WordDocument`, o `Workbook`/`Book`), sin macros VBA, objetos incrustados (`ObjectPool`, `Ole10Native`, `MBD…`), cifrado, campos DDE (Word) ni hojas de macros de Excel 4.0 o módulos VBA (registro `BOUNDSHEET` del libro).
  - El lector de ZIP y de OLE nunca usa más memoria que el tamaño del archivo (cadenas de sectores sin repetidos, tamaños declarados acotados).
- Antivirus: cada archivo se analiza con ClamAV (`clamd`, comando `INSTREAM`) antes de guardarse. Con malware responde `400`; si el antivirus no responde, `503` y no se guarda nada. En producción la API no arranca sin `CLAMAV_HOST`; fuera de producción, sin él, los archivos pasan con un aviso en el log. Docker Compose incluye el servicio `clamav`.
- Como máximo 8 cargas a la vez por instancia; una más responde `429` con `Retry-After` antes de leer el archivo.
- El archivo se guarda con la extensión de su tipo (un `.doc` y un `.docx` comparten el formato `WORD`), y la descarga toma la extensión y el tipo MIME del nombre guardado.
- Los archivos se guardan en el mismo servidor, en el volumen `evidence_data` que solo monta la API. No hay rutas estáticas ni listados: todo se consume por la API con sesión y token, y CORS solo admite los orígenes configurados.
- Cada IES tiene su carpeta, nombrada con su NIT, que se crea al registrarla. Con archivos dentro, el NIT no se puede cambiar, ni reutilizar en otra IES.
- El nombre del archivo es aleatorio y se conserva su hash SHA-256. Cada ruta de evidencias admite 60 peticiones por minuto y cuenta.
- Un reemplazo (`previousEvidenceId`) debe ser del mismo estudiante, periodo, plan, entrevista, ficha y tipo, y suma una versión. La anterior no se borra. Solo se reemplaza la última versión: si la anterior ya tiene una más nueva responde `409`. El bloqueo por beneficiario pone en fila los reemplazos simultáneos.
- La entrevista y la ficha, si se indican, deben ser del estudiante y del periodo (`404` si no).
- Con plan, este debe ser del estudiante y del periodo (si no, `404`), y el estudiante no puede estar `CONDONED`. El plan solo admite evidencias en `DRAFT`, `REJECTED`, `APPROVED` e `IN_PROGRESS`: en revisión, con el informe presentado o ya evaluado responde `409`. El estado se lee con `FOR SHARE`, así que un cambio de estado simultáneo espera a la carga.
- Fuera del alcance del usuario responde `404`. Un estudiante solo ve lo suyo.
- La carga y la revisión quedan en la bitácora, en la misma transacción. La carga (`EVIDENCE_UPLOAD`) guarda la versión, la evidencia que reemplaza y lo que tiene asociado; la revisión (`UPDATE`) guarda el estado y el comentario como motivo. Cada descarga queda en la bitácora (`EVIDENCE_DOWNLOAD`) con la versión y el hash.
- La descarga compara el archivo con el SHA-256 guardado al subirlo; si no coincide, responde `500` y no lo entrega.

## Pendiente de decisión

- Si una evidencia sin plan puede cargarse después de la condonación (hoy sí).
- Tiempo de conservación de los archivos y política de protección de datos (sección 16).
- Copia de seguridad del volumen `evidence_data` y almacenamiento compartido si hay más de una réplica de la API.
- Evidencia obligatoria por modalidad (F10.5): no se puede configurar.
- Semáforo del plan con las evidencias (F10.5): hoy solo lo calcula el motor de riesgo.
- Evidencias del plan de mejora (no promoción): la tabla `evidences` no tiene columna para él. La ejecución de actividad (`activity_execution_id`) tiene columna, pero la API no la expone.
