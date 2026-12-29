# Instalación en producción, para el equipo de infraestructura

Instala la API de Beca de tu Vida en su servidor, usando **su PostgreSQL** por URL. La web se instala aparte.

Más detalle (proxy, copias, restauración): [guía de `deploy/`](../../deploy/README.md).

## Antes de empezar, tengan listo

| Qué                                         | Detalle                                                                       |
| ------------------------------------------- | ----------------------------------------------------------------------------- |
| Servidor Linux                              | Docker Engine, Compose v2, Git, OpenSSL. 6 GB de memoria y 2 CPU recomendados |
| PostgreSQL (16 o posterior; probado con 16) | Base vacía y un usuario **dueño** de ella con permiso `CREATEROLE`            |
| Red                                         | El servidor de la aplicación llega al de base de datos                        |
| Dos direcciones HTTPS del mismo dominio     | Ej.: `becas.dominio.co` (web) y `api.dominio.co` (API)                        |
| Correo SMTP con TLS                         | Servidor, puerto, usuario, clave y remitente                                  |

Otros motores (Oracle, SQL Server, MySQL) **no** son compatibles.

## 1. Descargar

```sh
git clone https://github.com/Beca-de-tu-vida/bdv-backend.git
cd bdv-backend/deploy
```

## 2. Instalar

```sh
./scripts/lifecycle/install.sh
```

Pregunta las dos URL de su base, las direcciones, el correo y el primer administrador:

```text
postgresql://<dueño>:<clave>@<servidor>:5432/<base>
postgresql://bdv_app:<clave_app>@<servidor>:5432/<base>
```

- `bdv_app` lo crea la instalación; no debe existir antes. Ustedes eligen su clave.
- En las URL, codifiquen los caracteres especiales (`@` es `%40`); con TLS, `?sslmode=require`.
- Si su PostgreSQL es posterior a la 16, agreguen `PG_VERSION=<versión>` en `.env` para las copias.

## 3. Comprobar

```sh
curl http://127.0.0.1:3000/health/ready     # "status":"ok"
```

## 4. Publicar con HTTPS

La API solo escucha en `127.0.0.1:3000`. Usen el [ejemplo de Nginx](../../deploy/README.md#proxy-https).

## 5. Copias de seguridad

```sh
sudo ./scripts/backup/backup.sh /var/backups/bdv
```

Copia la base y los archivos. Prográmenlo cada noche ([ejemplo de `cron`](../../deploy/README.md#copias-de-seguridad)). Para enviarlas fuera del servidor, `sudo rclone config` y `BACKUP_REMOTE=destino:carpeta` en `.env`.

La **restauración** de la base la hace su administrador con el `database.dump` de la copia.

## 6. Actualizar

```sh
sudo ./scripts/lifecycle/update.sh <versión que les indiquemos>
```

## Cuidado

- Guarden una copia de `deploy/.env` fuera del servidor: sin sus claves no se recupera el acceso.
- **Nunca** ejecuten `docker compose down -v`: borra los archivos.
- Estado: `docker compose ps -a`. Errores: `docker compose logs --tail 100 migrate api`.
