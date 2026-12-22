# Seguridad de Redis

> **CONFIDENCIAL.** Documento de una auditoría de seguridad autorizada. Uso restringido al equipo del proyecto y a quienes éste autorice. No contiene secretos ni datos personales. Análisis estático: no se ejecutó Redis ni PostgreSQL; los comportamientos de falla se deducen del código, salvo la prueba de concepto de DX-002 (ajena a Redis).
>
> Versiones: `main` @ `4c8631c`, `origin/develop` @ `f967dee`. Estados: Confirmado, Potencial, Mitigado, No verificado, No aplicable.

## 1. Estado en main

**No aplicable al código.** `main` no tiene cliente ni dependencia de Redis (`package.json` sin `redis`/`ioredis`); el servicio existe en `docker-compose.yml` (con `REDIS_PASSWORD`, `requirepass`, puerto en `127.0.0.1`, `appendonly yes`) y el README lo presenta como servicio, lo que da una falsa sensación de límite compartido (DO-007, API-006). El limitador es en memoria por proceso (`ThrottlerModule.forRoot([{ttl:1000, limit:100}])`), se reinicia en cada despliegue y no se comparte entre réplicas. Acción mínima en `main`: eliminar Redis del compose/README o usarlo con política explícita.

## 2. Diseño en develop

| Elemento   | Observación                                                                                                                                                                                   |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Instancias | Dos: `cache` (política `allkeys-lfu`) y `seguridad` (`noeviction`, `REDIS_SECURITY_MAXMEMORY` 128 MB), sin puerto publicado, ACL `+@all -@dangerous` sobre `~bdv:*`                           |
| Claves     | Prefijo `bdv:<env>:v1:` con TTL; valores de caché con `sha256(key)`                                                                                                                           |
| Atomicidad | Scripts Lua: ventana deslizante de login (usa `TIME` de Redis, un solo `EVAL`, `ZADD` con UUID, `PEXPIRE`), contador del throttler (`INCR`+`PEXPIRE`), `LOOKUP/STORE` de la caché de contexto |
| Timeouts   | Conexión 2 s, comando 200 ms, sin cola de comandos, cortacircuitos                                                                                                                            |
| Respaldo   | Login: PostgreSQL (`login_attempts`, lock advisory por clave)                                                                                                                                 |

## 3. Fail-open o fail-closed por operación

| Operación                                                      | Si falla Redis                                                                                                                                                                   | Evaluación                                                                             |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Límite de login (por correo, IP, peticiones)                   | Decide PostgreSQL; si ambos fallan, `assertAllowed` lanza y el login **no se concede** (fail-closed). Con ambos operativos durante la ventana de transición gana el más estricto | Correcto; ver DX-011 y DX-012 para efectos secundarios                                 |
| Límite general de Nest (throttler)                             | Cae a memoria por proceso (**fail-open** parcial)                                                                                                                                | Aceptable para tráfico general; inaceptable para rutas sensibles si se ampliara su uso |
| Rutas nativas de better-auth (no sign-in)                      | Limitador nativo en memoria y solo activo en producción (DX-007)                                                                                                                 | Débil                                                                                  |
| Caché de contexto de autenticación (lectura)                   | Se consulta la fuente (PostgreSQL)                                                                                                                                               | Correcto                                                                               |
| Anuncio de cambio (`changing()`) antes de modificar un usuario | Solo la instancia local marca `stale`; otras réplicas siguen sirviendo entradas hasta 5 min (DX-009)                                                                             | **Fail-open parcial**, afecta revocación                                               |
| Caché de lectura (dashboard, modelos)                          | Se consulta la fuente                                                                                                                                                            | Correcto                                                                               |
| `/health/ready`                                                | Informa `up/down/disabled` de ambas instancias                                                                                                                                   | Divulga estado a anónimos (DX-006)                                                     |

## 4. Separación de usos

| Uso                                                                | Instancia                                                          | Riesgo                                                 |
| ------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------ |
| Caché de datos (dashboard, modelos)                                | `cache`                                                            | Un volcado de memoria expone agregados                 |
| Seguridad (límites de login, throttler, contexto de autenticación) | `seguridad`                                                        | Su compromiso permite forjar contexto de autenticación |
| Sesiones                                                           | No están en Redis: viven en PostgreSQL (`cookieCache` desactivado) | Positivo                                               |

Pero ambas instancias comparten **un solo usuario ACL y una sola contraseña**, y la contraseña aparece en argv del proceso y en la URL (DX-010): la segmentación es de proceso, no de credencial.

## 5. Estado por tema

| ID               | Tema                                                                                             | Sev.    | `main`         | `develop`                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------------ | ------- | -------------- | ----------------------------------------------------------------------------- |
| DO-007 / API-006 | Redis aprovisionado sin uso; límites en memoria                                                  | P2 / P3 | **Confirmado** | **Mitigado/parcial**                                                          |
| DX-007           | Rutas nativas distintas de sign-in sin Redis (recuperación, cambio de contraseña)                | P3      | No aplicable   | **Confirmado**                                                                |
| DX-008           | Redis opcional en silencio; `NODE_ENV` opcional; claves de entornos distintos pueden colisionar  | P3      | No aplicable   | **Confirmado**                                                                |
| DX-009 / DV-020  | Revocación con caché depende de un indicador por proceso                                         | P3 / P4 | No aplicable   | **Confirmado** en código / Potencial                                          |
| DX-010 / DP-012  | Contexto de autenticación sin firma, `v8.deserialize` de bytes de Redis, una credencial, sin TLS | P3      | No aplicable   | **Confirmado** en código; explotación Potencial (requiere escritura en Redis) |
| DX-011           | `noeviction` a 128 MB e inundación de claves (IPv6 sin agrupar por /64); sin alertas             | P3      | No aplicable   | **Potencial**                                                                 |
| DX-012           | `login_attempts` sin purga                                                                       | P3      | No aplicable   | **Confirmado**                                                                |
| DX-013           | Cualquiera puede bloquear 15 min la cuenta de otro (riesgo aceptado)                             | P3      | No aplicable   | **Confirmado**                                                                |
| DX-001           | Cubo de login por IP compartido con `TRUST_PROXY_HOPS=0`                                         | P2      | No aplicable   | **Confirmado** (código); producción Potencial                                 |

## 6. Recomendaciones

1. Firmar con HMAC (clave distinta de `BETTER_AUTH_SECRET`) el contexto de autenticación, o no cachear permisos; sustituir `v8.deserialize` por JSON.
2. Usuarios ACL distintos por instancia con comandos mínimos; sin `EVAL` en la instancia de caché; contraseña por `aclfile`, no por argv; TLS si Redis sale del host.
3. Agrupar IPv6 por /64, fijar límite de claves por prefijo, alertar al 70 % de `used_memory` y por `rejected_connections` (el plan de `specs/features/platform-security` prometía alertas: no implementadas).
4. Barrido periódico de `login_attempts` (por ejemplo, filas anteriores a 15 minutos).
5. Exigir en producción `NODE_ENV`, ambas URL de Redis (o un indicador `REDIS_DISABLED` consciente) y `TRUST_PROXY_HOPS`.

## 7. No verificado

Comportamiento real bajo caída de Redis o de PostgreSQL, ACL efectiva (`ACL LIST`), consumo de memoria, y Redis en el despliegue real (Dokploy). Pruebas sugeridas en `security-testing.md`.
