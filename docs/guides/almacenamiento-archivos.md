# Almacenamiento de archivos

Dónde quedan los archivos de evidencias, cómo comprobarlo y cómo recuperar los del volumen antiguo.

## Dónde se guardan

- La API los guarda en la carpeta `FILE_STORAGE_DIR`; si la variable no está, usa `storage` relativo a la carpeta de trabajo, que dentro del contenedor es `/app/storage`.
- `deploy/compose/docker-compose.dev.yml` monta en `/app/storage` el volumen `evidence_data`. Docker le antepone el nombre del proyecto: `bdv-backend_evidence_data`.
- Cada archivo queda en `<NIT>/<documento del estudiante>/<evidenciaId>.<ext>`:
  - `<NIT>`: NIT de la IES en mayúsculas.
  - `<documento del estudiante>`: número de documento; cualquier carácter que no sea letra, número, `_` o `-` se cambia por `-`.
  - `<evidenciaId>`: identificador de la evidencia. El nombre original no se usa en disco.
  - `<ext>`: `pdf`, `docx`, `png` o `jpg` (un `.jpeg` se guarda como `jpg`). Puede haber `xlsx` antiguos, que ya no se aceptan.
- La base de datos guarda esa ruta relativa. Los archivos solo se descargan por la API, con sesión y permiso.

## Cómo comprobarlo

1. Mira qué tiene montado el contenedor de la API:

   ```sh
   docker inspect -f '{{range .Mounts}}{{.Name}} -> {{.Destination}}{{println}}{{end}}' bdv-backend-api-1
   ```

   Debe salir `bdv-backend_evidence_data -> /app/storage`.

2. Lista los archivos:

   ```sh
   docker compose exec api find /app/storage -type f
   ```

Si el primer comando no muestra ningún volumen en `/app/storage`, el contenedor se creó sin él y los archivos están solo dentro del contenedor: **se pierden al recrearlo**. Antes de recrearlo, cópialos al equipo:

```sh
docker cp bdv-backend-api-1:/app/storage ./storage-backup
```

Después recrea el contenedor con `docker compose up -d api` y devuelve la copia al volumen:

```sh
docker compose cp ./storage-backup/. api:/app/storage
```

La carpeta `storage-backup` contiene datos personales: no la subas al repositorio y guárdala en un lugar protegido.

## Copiar desde el volumen antiguo

El volumen `bdv-backend_filestorage` es el nombre anterior. La copia lo monta en solo lectura y no lo borra ni lo modifica.

1. Comprueba que existe:

   ```sh
   docker volume ls --filter name=bdv-backend
   ```

2. Crea el volumen nuevo y el contenedor, si todavía no existen (si el contenedor actual no tiene volumen, haz primero la copia de la sección anterior):

   ```sh
   docker compose create api
   ```

3. Detén la API para que nadie suba archivos mientras copias:

   ```sh
   docker compose stop api
   ```

4. Copia sin sobrescribir lo que ya haya en el destino:

   ```sh
   docker run --rm \
     -v bdv-backend_filestorage:/from:ro \
     -v bdv-backend_evidence_data:/to \
     alpine sh -c 'cp -an /from/. /to/'
   ```

5. Arranca la API y repite la comprobación de arriba:

   ```sh
   docker compose start api
   ```

No borres `bdv-backend_filestorage` hasta confirmar que las evidencias antiguas se descargan desde la API. Evita `docker compose down -v`: borra los volúmenes declarados en el proyecto, incluidos la base de datos y las evidencias.
