# Seguridad de la plataforma

Estado: en implementación en `fix/security-audit`. Origen: auditoría del 21/12/2026. El plan aprobado
está en [`plan.md`](plan.md) y el avance, con sus desviaciones, en [`tasks.md`](tasks.md).

## Login

- 3 fallos por correo (sin mayúsculas ni espacios) cada 15 minutos: `429` con `Retry-After`. Un ingreso
  correcto borra esos fallos.
- Desde 30 fallos por IP en 15 minutos, cada intento de esa IP espera más (hasta 5 s); no se bloquea.
- 300 peticiones de login por IP cada 15 minutos.
- Vale igual para `/api/v1/auth/login` y `/api/auth/sign-in/email`. La primera solo acepta JSON (`415`).
- Los contadores se guardan con HMAC: ni correos ni IP en claro.

## Sesiones, límites y configuración

- Restablecer la contraseña cierra todas las sesiones. Desactivar un usuario también.
- `/api/auth/update-user` está deshabilitado: las cuentas las cambia la gestión de usuarios.
- La IP del cliente es `req.ip` según `TRUST_PROXY_HOPS`; `X-Forwarded-For` enviado por el cliente no cuenta.
- 120 peticiones por minuto y usuario; sin sesión, 100 por segundo e IP.
- El entorno se valida al arrancar. En producción se rechazan los valores publicados en `.env.example`.
- La API corre con un rol sin DDL (`DB_APP_USER`); las migraciones, con el dueño.
- `/health` indica que la API vive; `/health/ready`, que además responde PostgreSQL, e informa el estado de
  las dos instancias de Redis sin fallar por ellas.

## Redis

PostgreSQL sigue siendo la única fuente de verdad. Hay dos instancias, publicadas solo en `127.0.0.1` en desarrollo y sin puerto en producción, con el
usuario `bdv` limitado a las claves `bdv:*` y sin comandos destructivos ni administrativos:

| Instancia        | Política                        | Guarda                                                    |
| ---------------- | ------------------------------- | --------------------------------------------------------- |
| `redis-cache`    | `allkeys-lfu`, sin persistencia | Tablero, catálogo de actividades, modelos de calificación |
| `redis-security` | `noeviction`, AOF               | Intentos de login, límite general, sesiones y versiones   |

Las claves empiezan por `bdv:<entorno>:v1:`. Cada operación espera 200 ms como máximo, no se encola ni
se reintenta, y tras 5 fallos seguidos no se vuelve a probar durante 5 s.

### Cachés

| Dato                              | Vida                                   | Se descarta                                                                                 |
| --------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------- |
| Tablero                           | 60 s                                   | Por tiempo. La clave lleva usuario, rol, IES y filtros                                      |
| Catálogo de actividades           | 15 min                                 | Por tiempo                                                                                  |
| Modelos de calificación (listado) | 10 min                                 | Al crear, revisar, editar o publicar                                                        |
| Sesión, rol, estado e IES         | 30 s desde el último uso, máximo 5 min | Al cerrar o revocar sesiones, cambiar contraseña o correo, o editar o desactivar el usuario |

Ninguna sesión vive en caché más allá de su expiración. Antes de cambiar un usuario se sube su versión y
se le deja fuera de la caché 30 s, para que una lectura anterior al cambio no se guarde.

### Si Redis cae

- Caché: se lee PostgreSQL; el límite del pool de conexiones acota la concurrencia.
- Sesiones: cada petición lee PostgreSQL. Si no se pudo anunciar un cambio, al volver Redis se descarta
  toda la caché de sesiones.
- Login: el mismo límite se cuenta en PostgreSQL (`login_attempts`). Tras un fallo, durante una ventana
  se consultan los dos y gana el más estricto.
- Límite general: contador en memoria de cada instancia.

La API reconecta sola. Cada cambio de estado queda en el log (`Degraded`, `Recovered`).

### Recuperación

1. `GET /health/ready` dice qué instancia está `down`.
2. `docker compose up -d redis-cache redis-security`.
3. `redis-cache` se puede vaciar recreando el contenedor. El volumen `redisdata` de `redis-security` no
   se borra en caliente: reinicia las ventanas de login.

## Importación idempotente

`POST /api/v1/beneficiaries/import` acepta la cabecera opcional `Idempotency-Key`. Contrato para el
frontend:

- Generar un UUID al elegir el archivo y repetirlo en cada reintento de esa importación.
- Misma clave y archivo: devuelve el primer resultado sin volver a importar.
- `409`: todavía se está procesando; reintentar más tarde.
- `422`: la clave ya se usó con otro archivo. `400`: no es un UUID.
- Las claves duran 24 horas. Una operación sin avance durante 5 minutos se considera abandonada, y el
  siguiente reintento sigue desde la última fila anotada.
