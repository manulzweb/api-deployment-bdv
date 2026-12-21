# Especificación de evidencias (HU-16, BDV-016)

Fuente: diseño funcional, F10 y secciones 7, 11 y 14.4.

## Requisitos

- `POST /api/v1/beneficiaries/:beneficiaryId/evidences` (`multipart/form-data`, permiso `evidence:upload`): un archivo asociado al estudiante y a un periodo académico, con tipo de evidencia y, opcionalmente, plan de condonación y evidencia anterior.
- `GET …/evidences` (lista paginada, filtro `periodId`), `GET …/evidences/:evidenceId` y `GET …/evidences/:evidenceId/file` (descarga).
- `PATCH …/evidences/:evidenceId/review`: `ACCEPTED` o `REJECTED` con comentario, solo sobre una evidencia `PENDING`.

## Reglas

- Formatos: PDF, DOCX, PNG, JPG y JPEG, de máximo 10 MiB. La extensión, el tipo declarado y el contenido deben coincidir. No se aceptan `.doc`, hojas de cálculo ni documentos con macros. El diseño funcional (14.2) también pide Excel; se retiró por decisión del 21/12/2026.
- Los archivos se guardan en el mismo servidor, en el volumen `evidence_data` que solo monta la API. No hay rutas estáticas ni listados: todo se consume por la API con sesión y token, y CORS solo admite los orígenes configurados.
- Cada IES tiene su carpeta, nombrada con su NIT, que se crea al registrarla. Con archivos dentro, el NIT no se puede cambiar, ni reutilizar en otra IES.
- Dentro, cada estudiante tiene su carpeta, nombrada con su número de documento (los caracteres que no sean letras, números, `-` o `_` se cambian por `-`): `NIT/documento/archivo`. Si el documento se corrige, los archivos anteriores conservan su ruta y los nuevos van a la carpeta nueva.
- El nombre del archivo es aleatorio y se conserva su hash SHA-256. Cada ruta de evidencias admite 60 peticiones por minuto y cuenta.
- Un reemplazo (`previousEvidenceId`) debe ser del mismo estudiante, periodo, plan y tipo, y suma una versión. La anterior no se borra.
- Con plan, este debe ser del estudiante y del periodo, y el estudiante no puede estar `CONDONED`.
- Fuera del alcance del usuario responde `404`. Un estudiante solo ve lo suyo.
- La carga y la revisión quedan en la bitácora.

## Pendiente de decisión

- Quién revisa: hoy solo el administrador (`ies:configure`). El supervisor aprueba planes pero no revisa sus evidencias.
- Si una evidencia sin plan puede cargarse después de la condonación (hoy sí).
- Tiempo de conservación de los archivos y política de protección de datos (sección 16).
- Copia de seguridad del volumen `evidence_data` y almacenamiento compartido si hay más de una réplica de la API.
