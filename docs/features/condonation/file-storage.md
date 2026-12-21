# Almacenamiento privado de archivos

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

## Identificación

- Casos de uso: [UC-138](../../use-cases/condonation/UC-138-store-private-file.md)
- Nombre: Almacenamiento privado de archivos
- Dominio: condonation
- Estado: Implementado

## Objetivo

Guardar los archivos en un volumen privado, una carpeta por IES y por estudiante, accesible solo a través de la API.

## Actores

Sistema (módulos `evidences` e `ies`).

## Precondiciones

`FILE_STORAGE_DIR` escribible (por defecto `storage`).

## Disparador

Arranque, alta o cambio de NIT de una IES, subida y descarga.

## Ruta feliz

1. Al arrancar crea la raíz (0700).
2. Al crear una IES o cambiar su NIT, `IesService` crea la carpeta (NIT en mayúsculas) y rechaza una que ya tenga archivos.
3. `write` valida cada segmento, crea carpetas y escribe con `wx` y 0600.
4. `open` usa `O_NOFOLLOW`; `remove` es idempotente.

## Flujos alternativos

Un NIT anterior a la regla actual no tiene carpeta y puede cambiarse; subir a esa IES responde 409.

## Flujos de excepción

| Status | Mensaje                                                                    | Condición                                                | Origen                                                                                                  |
| ------ | -------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 409    | `The tax id of an IES cannot change once the IES stores files.`            | Cambio de NIT con archivos                               | [`ies.service.ts:190`](../../../app/src/modules/ies/ies.service.ts#L190)                                |
| 409    | `The storage folder of tax id "<nit>" already holds files of another IES.` | Reutilización de carpeta                                 | [`ies.service.ts:208`](../../../app/src/modules/ies/ies.service.ts#L208)                                |
| 500    | `"<segment>" is not a valid storage name.` (se registra, no se expone)     | Segmento inválido                                        | [`local-file-storage.ts:118`](../../../app/src/modules/storage/local-file-storage.ts#L118)              |
| 401    | (guard de autenticación; puede incluir `errorCode`)                        | Sin JWT válido o sin sesión/usuario vigente              | transversal                                                                                             |
| 403    | (guard de autorización)                                                    | El rol no tiene ningún permiso exigido (deny-by-default) | [`require-permission.decorator.ts`](../../../app/src/common/decorators/require-permission.decorator.ts) |
| 429    | ThrottlerException                                                         | Límite global (100 peticiones/s) o el propio de la ruta  | [`throttle.ts`](../../../app/src/config/throttle.ts#L8)                                                 |
| 500    | Internal server error                                                      | IES sin esquema migrado o error no controlado            | [`tenant-prisma.service.ts`](../../../app/src/database/tenant-prisma.service.ts#L55)                    |

No hay filtro de excepciones propio: el cuerpo es el de NestJS, `{statusCode, message, error}`; en validación Zod `message` es una lista.

## Postcondiciones

Archivo creado, leído o borrado dentro de la raíz.

## Contrato de API

Prefijo `/api/v1`. Headers: `Authorization: Bearer <jwt>`. Las peticiones que no son GET exigen además `X-CSRF-Token` (obtenido en `GET /api/v1/csrf-token`) y las cookies `csrf_client` y `csrf_token` (con prefijo `__Host-` en producción).

## Reglas de negocio

- **BR-CON-33** El almacenamiento valida cada segmento de ruta, no sigue enlaces en el último segmento, no sobrescribe y usa permisos 0700/0600. [`local-file-storage.ts:23`](../../../app/src/modules/storage/local-file-storage.ts#L23)
- **BR-CON-34** El NIT de una IES queda bloqueado cuando su carpeta contiene archivos, y no se reutiliza una carpeta con archivos. [`ies.service.ts:188`](../../../app/src/modules/ies/ies.service.ts#L188)

## Componentes involucrados

`StorageModule`, `LocalFileStorage` (implementa `FileStorage` e `IesFolders`), `iesStorageFolder`, `IesService`, `IesServiceFolderDirectory`.

## Seguridad

Path traversal: segmentos `^[A-Za-z0-9][A-Za-z0-9._-]*$` sin `..`, resolución y comprobación de que la ruta queda bajo la raíz; ningún segmento viene directamente de la petición (NIT, documento saneado y UUID). No hay listado ni servidor estático. Límites: solo los de la subida; sin cuota, cifrado en reposo propio ni borrado.

Riesgos:

- **F-CON-08** (security, confirmado, media): Sin cuota de almacenamiento por beneficiario o IES, ni borrado o retención: una cuenta puede subir hasta 60 archivos de 10 MiB por minuto. Evidencia: [`file-storage.ts:15`](../../../app/src/config/file-storage.ts#L15), [`evidences.service.ts:87`](../../../app/src/modules/evidences/evidences.service.ts#L87). Recomendación: Cuota por beneficiario/IES, alerta de disco y política de retención.
- **F-CON-10** (technical, confirmado, media): Un número de documento que empiece por un carácter no alfanumérico (el esquema admite cualquier texto de 1 a 30) produce un segmento de carpeta inválido y la subida responde 500. Evidencia: [`evidences.service.ts:321`](../../../app/src/modules/evidences/evidences.service.ts#L321), [`local-file-storage.ts:23`](../../../app/src/modules/storage/local-file-storage.ts#L23). Recomendación: Derivar la carpeta del id del beneficiario o validar el documento en el alta.
- **F-CON-15** (technical, potencial, baja): Fallo de escritura o caída entre escribir el archivo y confirmar la fila deja archivos huérfanos (write está fuera del try); O_NOFOLLOW no cubre enlaces en carpetas intermedias. Evidencia: [`evidences.service.ts:87`](../../../app/src/modules/evidences/evidences.service.ts#L87), [`local-file-storage.ts:83`](../../../app/src/modules/storage/local-file-storage.ts#L83). Recomendación: Limpiar en error de escritura y barrido de huérfanos.

## Persistencia

Sistema de archivos local (volumen `evidence_data` en `/app/storage` según `docker-compose.yml`). Con varias instancias se requiere volumen compartido. No tiene tablas; `evidences.file_path` guarda `NIT/documento/uuid.ext`.

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  S["Sistema"] --> U(("UC-138 Custodiar archivo"))
```

### Secuencia

```mermaid
sequenceDiagram
  participant S as Servicio
  participant F as LocalFileStorage
  participant D as Disco
  S->>F: write ref y contenido
  F->>F: validar segmentos
  F->>D: mkdir y writeFile wx
  F-->>S: ok
```

### Actividad

```mermaid
flowchart TD
  A["Operación"] --> B{"Segmentos válidos y dentro de la raíz"}
  B -- no --> X["Error"]
  B -- sí --> C["write, open o remove"]
```

## Pruebas

Existentes: `local-file-storage.spec.ts` (permisos, no sobrescritura, traversal, symlink final), `evidences.e2e-spec.ts` (NIT bloqueado, sin acceso estático). No cubierto: symlink en carpeta intermedia, disco lleno.

## Trazabilidad

| Comportamiento         | Archivo                                                                                    | Clase o función       | Evidencia |
| ---------------------- | ------------------------------------------------------------------------------------------ | --------------------- | --------- |
| Validación de segmento | [`local-file-storage.ts:116`](../../../app/src/modules/storage/local-file-storage.ts#L116) | `assertSegment`       | línea 116 |
| Confinamiento          | [`local-file-storage.ts:106`](../../../app/src/modules/storage/local-file-storage.ts#L106) | `inside`              | línea 106 |
| Escritura exclusiva    | [`local-file-storage.ts:69`](../../../app/src/modules/storage/local-file-storage.ts#L69)   | `write`               | línea 69  |
| Sin seguir enlaces     | [`local-file-storage.ts:79`](../../../app/src/modules/storage/local-file-storage.ts#L79)   | `open`                | línea 79  |
| Nombre de carpeta      | [`ies-storage-folder.ts:22`](../../../app/src/common/utils/ies-storage-folder.ts#L22)      | `iesStorageFolder`    | línea 22  |
| Bloqueo de NIT         | [`ies.service.ts:184`](../../../app/src/modules/ies/ies.service.ts#L184)                   | `assertNitIsUnlocked` | línea 184 |
