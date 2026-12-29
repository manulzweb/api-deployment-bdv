# Instalación en producción

Guía para instalar, actualizar, respaldar y restaurar la API en un servidor propio. El frontend vive en otro repositorio y se instala aparte.

## Si ya tenía una instalación

Los Compose están en `compose/` y los scripts en `scripts/`. Antes de actualizar:

1. Añadir `COMPOSE_FILE=compose/docker-compose.prod.yml` a `.env`.
2. Cambiar en `cron` la ruta de la copia a `deploy/scripts/backup/backup.sh`.
3. Hacer esta primera actualización a mano (no con el `update.sh` anterior).

Los volúmenes no cambian: el proyecto sigue siendo `bdv-prod`.

## Staging en Dokploy

`compose/docker-compose.dokploy-staging.yml` es solo para pruebas previas, no para producción.

- **Compose Path:** `./deploy/compose/docker-compose.dokploy-staging.yml`.
- **Dominio:** servicio `api`, puerto `3000`, con HTTPS.
- **Base de datos:** un PostgreSQL propio de staging, nunca el de producción.
- **Variables:** las de `.env.example`, escritas en Dokploy, con las claves generadas a mano (`openssl rand -hex 32`). No hacen falta `COMPOSE_FILE` ni `API_PORT`.
- **Primer administrador:** en la terminal del contenedor `api`, `node dist/create-admin.js --email <correo> --name "<nombre>"`.
- Los scripts de `scripts/` son para producción y no aplican aquí.

## Qué se necesita

- Un servidor Linux con Docker Engine y Compose v2. Los límites de los contenedores suman unos 2,6 GB de memoria; se recomiendan 6 GB, 2 CPU y disco para la base, los archivos y las copias.
- Git, Bash y OpenSSL, y salida a Internet para construir las imágenes. Sin Internet: [servidor sin Internet](#servidor-sin-internet).
- Dos direcciones con certificado HTTPS **bajo el mismo dominio**, por ejemplo `becas.example.gov.co` y `api.example.gov.co`. En dominios distintos el navegador no envía las cookies y no se puede iniciar sesión.
- Una cuenta SMTP con TLS y un certificado reconocido. Un servidor de correo interno sin TLS o con certificado propio no funciona con esta configuración.

## Base de datos

Producción usa **su PostgreSQL** (16 o posterior; probado con 16), por URL: el Compose no trae base de datos. Otros motores (Oracle, SQL Server, MySQL) no son compatibles.

Su administrador entrega una base vacía y un usuario **dueño** de ella con permiso `CREATEROLE`, accesible desde este servidor. El dueño aplica las migraciones y crea `bdv_app`, el usuario de la aplicación, que no debe existir antes.

`./scripts/lifecycle/install.sh` pregunta las dos URL (`DATABASE_OWNER_URL` y `DATABASE_URL`). Los caracteres especiales de las claves van codificados (`@` es `%40`); con TLS se añade `?sslmode=require`.

## Instalar

Lo más rápido: `./scripts/lifecycle/install.sh` pregunta los datos, arranca y crea el primer administrador. Los pasos a mano son:

Desde la carpeta `deploy/` del repositorio, en la versión que se va a entregar:

1. Crear la configuración. Genera las claves, pone en `BDV_VERSION` la versión del repositorio y no reemplaza un `.env` existente:

   ```sh
   ./scripts/lifecycle/init-env.sh
   ```

2. Completar en `.env` las direcciones y el SMTP.
3. Construir y arrancar. Las migraciones se aplican solas antes de que la API reciba peticiones:

   ```sh
   docker compose up -d --build api worker tenant-migrator
   docker compose up -d --wait api
   ```

4. Comprobar. Debe responder `"status":"ok"`:

   ```sh
   curl http://127.0.0.1:3000/health/ready
   ```

5. Poner el [proxy HTTPS](#proxy-https) delante.
6. Crear el primer administrador. Llega un correo con el enlace para elegir la contraseña:

   ```sh
   docker compose exec api node dist/create-admin.js --email admin@example.com --name "Nombre Apellido"
   ```

7. Programar las [copias de seguridad](#copias-de-seguridad) antes de cargar datos reales.

La base empieza sin datos de demostración; solo se cargan las universidades del programa y sus programas ([datos base](../docs/database/base-data.md)).

**Guarde una copia de `.env` en un lugar seguro, separada de los respaldos.**

### Primer administrador

- Si el correo falla, el comando termina con error. Corrija el SMTP, ejecute de nuevo el paso 3 y repita con el mismo correo: envía otro enlace.
- Se niega si ya hay otro administrador activo: los demás se crean desde la aplicación.
- Queda en la bitácora con el autor `system`.

## Proxy HTTPS

La API escucha solo en `127.0.0.1:3000`. Ejemplo para Nginx en el mismo servidor:

```nginx
server {
  listen 443 ssl;
  server_name api.example.gov.co;
  ssl_certificate     /etc/ssl/bdv/fullchain.pem;
  ssl_certificate_key /etc/ssl/bdv/privkey.pem;

  # Las evidencias admiten hasta 10 MB.
  client_max_body_size 12m;

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    # La promoción masiva de una universidad grande puede tardar más de un minuto.
    proxy_read_timeout 300s;
  }
}
```

- Si hay otro proxy o balanceador antes de este, `TRUST_PROXY_HOPS` debe decir cuántos son en total. Con un número equivocado, los límites de intentos cuentan la IP que no es.
- Si el proxy está en otro servidor, cambie `API_BIND` y permita ese puerto solo desde el proxy. Docker publica puertos sin pasar por `ufw`.

<!-- Captcha desactivado por ahora en el código.

## Captcha (opcional)

Protege el inicio de sesión y la recuperación de contraseña. Enciéndalo solo cuando el frontend instalado ya muestre el captcha; si no, nadie podrá iniciar sesión.

1. Crear el sitio en el proveedor (Cloudflare Turnstile, Google reCAPTCHA o hCaptcha) con el dominio del frontend. Entrega una clave pública, que va en el frontend, y una secreta.
2. Poner la secreta en `CAPTCHA_SECRET_KEY` y el proveedor en `CAPTCHA_PROVIDER`, dentro de `.env`.
3. Repetir el paso 3 de [Instalar](#instalar).

La API consulta al proveedor en cada intento, así que necesita salida a Internet. Si no la tiene, responde `503` y nadie entra: deje la clave vacía y vuelva a levantar los servicios.

-->

## Copias de seguridad

Sin detener la API, y cada uno verifica su copia y borra las propias de más de 14 días (`BACKUP_KEEP_DAYS`):

| Script              | Qué copia                                 |
| ------------------- | ----------------------------------------- |
| `backup-db.sh`      | Su base de datos, por URL                 |
| `backup-volumes.sh` | Los volúmenes de evidencias y de reportes |
| `backup.sh`         | Los dos, primero la base                  |

```sh
sudo ./scripts/backup/backup.sh /var/backups/bdv
```

### Enviar las copias a otro sitio

Con [rclone](https://rclone.org) (Drive, S3, otro servidor por SFTP):

1. Instalar `rclone` y crear el destino con `sudo rclone config` (el mismo usuario que hace la copia).
2. Poner en `.env` `BACKUP_REMOTE=nombre:carpeta`.

Cada copia se sube al terminar; si la subida falla, el script termina con error y la copia queda en el servidor. `BACKUP_KEEP_DAYS` no borra nada en el destino remoto, y las copias van sin cifrar salvo que use un destino `crypt` de rclone.

Redis no se copia: guarda sesiones y trabajos en cola, que no deben volver del pasado.

Para hacerla cada noche a las 2:00, en `/etc/cron.d/bdv-backup`, con la ruta real del repositorio:

```text
0 2 * * * root /opt/bdv-backend/deploy/scripts/backup/backup.sh /var/backups/bdv >> /var/log/bdv-backup.log 2>&1
```

- **Cada noche hay que llevar la copia a otro equipo.** El script no lo hace, y si se daña el disco se pierden las dos.
- Las copias tienen datos personales y no van cifradas. El destino debe estar cifrado y con acceso restringido.
- Si una de las dos copias falla, la otra se hace igual y el script termina con error. Para recibir el aviso, poner en `.env` `BACKUP_ALERT_COMMAND=/ruta/a/un/programa`, que recibe el mensaje como argumento (correo, chat u otro).
- `check.sh` avisa si la copia más reciente tiene más de 26 horas (`BACKUP_MAX_AGE_HOURS`), también cuando el cron nunca corrió. Prográmelo aparte, por ejemplo `0 8 * * * root /opt/bdv-backend/deploy/scripts/backup/check.sh /var/backups/bdv`.
- **Ensaye la restauración** cada mes: `sudo ./scripts/recovery/verify-backup.sh /var/backups/bdv/bdv-db-<fecha>` carga la copia en un PostgreSQL temporal, sin tocar la base instalada.
- Con una copia diaria se puede perder hasta un día de trabajo. Si no es aceptable, programe más de una.

## Restaurar

1. Detener la aplicación: `docker compose stop api worker tenant-migrator`.
2. Su administrador carga el `database.dump` de la copia en una base vacía del mismo dueño.
3. Apuntar las dos URL de `.env` a esa base y arrancar: `docker compose up -d api worker tenant-migrator`.
4. Restaurar los archivos: `sudo ./scripts/recovery/restore.sh /var/backups/bdv/bdv-files-20270115-020000`.

**Ensáyelo en un servidor de prueba antes de salir a producción** y cada cierto tiempo.

## Actualizar

Con un solo comando, que hace la copia, trae la versión y reinicia: `sudo ./scripts/lifecycle/update.sh v1.1.0`. Los pasos a mano son:

1. Hacer una copia de seguridad.
2. Traer la versión nueva y, en `.env`, poner su etiqueta (por ejemplo, `v1.1.0`) en `BDV_VERSION`.
3. Repetir el paso 3 de la instalación. La API se interrumpe unos segundos.

**Volver atrás:** si la versión nueva no trajo migraciones, basta con la etiqueta anterior en `BDV_VERSION` y `docker compose up -d api worker tenant-migrator`. Si las trajo, hay que restaurar además la copia del paso 1, porque las migraciones no se deshacen.

## Operar

| Para                     | Comando                                    |
| ------------------------ | ------------------------------------------ |
| Ver el estado            | `docker compose ps -a`                     |
| Ver los logs de la API   | `docker compose logs -f --tail 100 api`    |
| Ver los trabajos         | `docker compose logs -f --tail 100 worker` |
| Ver las migraciones      | `docker compose logs migrate`              |
| Universidades al día     | `./scripts/monitoring/check-tenants.sh`    |
| Detener sin borrar datos | `docker compose down`                      |

- **Nunca use `docker compose down -v`: borra la base y los archivos.**
- Conviene vigilar `GET /health/ready` y el espacio en disco.
- **Universidades sin actualizar:** programe `check-tenants.sh` en el cron, por ejemplo `*/15 * * * * root /opt/bdv-backend/deploy/scripts/monitoring/check-tenants.sh`. Si alguna quedó fuera, termina con error y ejecuta `ALERT_COMMAND` (o `BACKUP_ALERT_COMMAND`) de `.env`. La API escribe además `IES_DATA_UNAVAILABLE ies=…` en sus logs.
- Si una universidad falla al migrar, las demás siguen funcionando y sus consultas consolidadas responden `503`. `update.sh` e `install.sh` terminan con error.
- `worker` calcula el riesgo, genera los reportes y envía las alertas. Si está detenido, la API sigue respondiendo y el trabajo espera hasta que vuelva: vigile que esté en ejecución.
- Al registrar una universidad, `tenant-migrator` crea su esquema en pocos segundos.

## Servidor sin Internet

En un equipo con Internet y la misma arquitectura de procesador, construya y exporte las imágenes. Compose exige un `.env` completo, aunque sea provisional:

```sh
docker compose build
docker compose pull redis-cache
docker save $(docker compose config --images | sort -u) | gzip > bdv-images.tar.gz
```

En el servidor, con el mismo valor de `BDV_VERSION`:

```sh
docker load < bdv-images.tar.gz
docker compose stop tenant-migrator
docker compose up -d --no-build api worker tenant-migrator
docker compose up -d --no-build --wait api
```
