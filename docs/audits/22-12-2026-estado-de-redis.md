# Estado de Redis

Fecha: 22/12/2026. Rama: `improve-v2`, que en este punto es igual a `develop`. En `main` no hay cliente Redis.

Este documento describe cómo funciona Redis hoy, qué se sabe que funciona, qué no, y si resuelve un problema real. Sale de la lectura del código y de la configuración. **No se levantó Redis ni se probó en ejecución en esta revisión.**

## Resumen

- Redis está implementado y conectado a la aplicación, con dos instancias de roles distintos.
- **No hay evidencia de que hoy resuelva un problema real.** La API corre en una sola instancia, el respaldo en Postgres ya sobrevive a reinicios y nadie ha medido qué ahorra. Es una optimización preventiva.
- **No está listo para producción** (ver [Qué falta](#qué-falta)). El punto más importante: es opcional en silencio, y si falta la configuración, la aplicación arranca sin él.
- Hay una decisión pendiente: terminarlo y hacerlo obligatorio, o simplificar y quitarlo hasta que una medición lo justifique.

## Arquitectura

Hay dos instancias de `redis:7.4-alpine` en `docker-compose.yml`, sin puertos publicados y accesibles solo desde la red `backend`.

|                       | `redis-cache`                        | `redis-security`                                    |
| --------------------- | ------------------------------------ | --------------------------------------------------- |
| Para qué              | Datos que se pueden reconstruir      | Contadores y versiones que no deben perderse        |
| Memoria máxima        | 128 MB (`REDIS_CACHE_MAXMEMORY`)     | 128 MB (`REDIS_SECURITY_MAXMEMORY`)                 |
| Límite del contenedor | 192 MB (`REDIS_MEM_LIMIT`)           | 192 MB                                              |
| Si se llena           | Borra lo menos usado (`allkeys-lfu`) | No borra nada (`noeviction`): rechaza escribir      |
| Persistencia          | Ninguna                              | AOF con `appendfsync everysec`, volumen `redisdata` |
| Variable de conexión  | `REDIS_CACHE_URL`                    | `REDIS_SECURITY_URL`                                |

- **Acceso:** el usuario `default` está desactivado. La API usa el usuario `bdv`, con permiso solo sobre claves `bdv:*` y sin comandos peligrosos (`+@all -@dangerous`). Hay **una sola contraseña** (`REDIS_PASSWORD`) para las dos instancias.
- **Claves:** llevan el prefijo `bdv:<entorno>:v1:`, así que un entorno no mezcla claves con otro.
- **Cliente:** `node-redis`, con una conexión por instancia, no por petición.

### Comportamiento de la conexión

| Parámetro                           | Valor            |
| ----------------------------------- | ---------------- |
| Tiempo para conectar                | 2 segundos       |
| Tiempo por comando                  | 200 milisegundos |
| Fallos para abrir el cortacircuitos | 5                |
| Tiempo abierto el cortacircuitos    | 5 segundos       |
| Espera máxima de reconexión         | 5 segundos       |
| Cola de comandos sin conexión       | No hay           |

Un comando que supera 200 ms se considera fallido. Tras 5 fallos seguidos, la API deja de intentar Redis durante 5 segundos y usa el respaldo.

## Qué hace hoy

### En `redis-cache`

| Qué se guarda                    | Dónde se usa                    | Duración                               |
| -------------------------------- | ------------------------------- | -------------------------------------- |
| Analíticas del dashboard         | `dashboard.service.ts`          | 60 segundos                            |
| Lista de modelos de calificación | `grading-models.service.ts`     | 10 minutos                             |
| Catálogo de actividades          | `activity-catalog.service.ts`   | 15 minutos                             |
| Contexto de autenticación        | Servicio de usuario autenticado | 30 s de inactividad, 5 min como máximo |

- **Invalidación:** cada espacio tiene un número de versión en la clave. Invalidar es incrementarlo, y las entradas viejas quedan huérfanas hasta que expiren.
- **Vencimiento:** las entradas caducan hasta un 10 % antes de su tiempo, para que no caduquen todas a la vez.
- **Peticiones simultáneas:** si varias fallan a la vez en una instancia, comparten una sola consulta a la base.
- **Estadísticas:** cada 1.000 consultas se registra la tasa de aciertos y fallos.
- **Contexto de autenticación:** sin esta caché, cada petición autenticada hace dos consultas a Postgres (la sesión y el usuario). Con ella, si el contexto está guardado, se saltan.

### En `redis-security`

| Qué se cuenta                       | Límite                                                                                                          |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Peticiones de una cuenta con sesión | 120 por minuto (`RATE_LIMIT_USER_PER_MINUTE`)                                                                   |
| Peticiones anónimas                 | 100 por segundo por IP                                                                                          |
| Fallos de login por correo          | 3 cada 15 minutos (`LOGIN_MAX_FAILURES_PER_EMAIL`)                                                              |
| Peticiones de login por IP          | 300 cada 15 minutos (`LOGIN_MAX_REQUESTS_PER_IP`)                                                               |
| Fallos de login por IP              | Desde el fallo 30 (`LOGIN_IP_FAILURES_BEFORE_DELAY`), cada intento espera 500 ms más, hasta 5 s. No se bloquea. |

Los contadores usan scripts Lua atómicos con ventana deslizante y el reloj del servidor Redis. También guarda las versiones que invalidan el contexto de autenticación.

### Estado

`/health/ready` informa del estado de las dos conexiones. Si Redis cae, responde que está degradado y no falla. Solo Postgres hace fallar esa comprobación.

## Si Redis cae

| Qué                          | Qué pasa                                                                                                                                          |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Caché de lectura             | Se consulta la base directamente.                                                                                                                 |
| Contexto de autenticación    | Cada petición consulta Postgres, como antes de existir la caché.                                                                                  |
| Límite de login              | Cae a un limitador en Postgres (`postgres-attempt-limiter`). Empieza sin los fallos ya contados en Redis: como máximo 3 intentos extra por caída. |
| Límite general de peticiones | Cae a memoria de cada proceso, sin compartir entre instancias.                                                                                    |

La conmutación al respaldo es automática. **Cuánto tarda y si se recupera bien no está comprobado en esta revisión.**

## Qué funciona, con evidencia

- El código del cliente, los scripts Lua, la caché, el limitador y el respaldo tienen pruebas unitarias que pasan en `improve-v2` (1.540 pasan, 3 fallan por enlaces simbólicos en Windows en otro módulo).
- Los e2e pasan 206 de 206.
- El plan de la funcionalidad (`specs/features/platform-security/tasks.md`) declara pruebas con Redis y Postgres reales y una prueba del compose completo, incluida la caída de Redis. **Esa afirmación no se verificó aquí**: las pruebas de integración no se ejecutaron porque Docker estaba apagado.

## Qué no funciona o no existe

| Qué                                    | Estado                                                                                                         |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Redis obligatorio en producción        | **No.** Las dos URLs son opcionales. Sin ellas, la app arranca sobre la base y sin aviso claro.                |
| TLS                                    | No. Solo se accede dentro de la red del compose.                                                               |
| Alertas y métricas                     | No. Solo hay logs y `/health/ready`. El plan lo prometía.                                                      |
| Una credencial por instancia y uso     | No. Hay una sola contraseña y un solo usuario.                                                                 |
| Firma del contexto de autenticación    | No. Se guarda sin firmar y se lee con `v8.deserialize`. Quien acceda a `redis-cache` podría inyectar permisos. |
| Purga de la tabla de respaldo de login | No. La tabla `login_attempts` crece sin límite durante un corte de Redis.                                      |
| Cola de reportes                       | No usa Redis. Usa PostgreSQL. BullMQ y Redis para eso están registrados como deuda técnica.                    |
| Medición del beneficio                 | No. Nadie ha medido aciertos, ahorro de consultas ni carga.                                                    |

### Limitaciones del diseño actual

- **Revocación de sesiones:** con la caché de autenticación, un cambio puede tardar hasta 5 minutos en reflejarse, y varios cambios no la invalidan.
- **IPv6:** se escribe de forma canónica pero no se agrupa por prefijo. Quien rota direcciones dentro de su bloque evade el límite.
- **Bloqueo ajeno:** cualquiera puede bloquear el login de otra persona 15 minutos, probando su correo 3 veces. El equipo lo aceptó como costo del límite.
- **Caché de listas:** el catálogo y el dashboard no se invalidan; cambian al vencer su duración.
- **Detrás de un proxy:** con `TRUST_PROXY_HOPS` en 0 (valor por defecto), todos los usuarios comparten el mismo contador de login por IP, y bastan 300 peticiones para dejar sin login a toda la plataforma.

## ¿Resuelve algo?

**Lo que aporta de verdad:**

- Los contadores de login sobreviven a un reinicio de la API, porque `redis-security` persiste a disco.
- Se ahorran dos consultas a Postgres por petición autenticada y las del dashboard y los catálogos.

**Por qué el beneficio es dudoso hoy:**

- La API corre en una sola instancia. Los límites "distribuidos" solo importan con varias.
- El respaldo en Postgres también sobrevive a reinicios, así que Redis no es necesario para que el límite de login sea correcto.
- El sistema es de un programa municipal, con pocos operadores. Dos consultas por petición probablemente no son un cuello de botella. Eso es una suposición, no un dato.

**Lo que cuesta:** dos contenedores más para operar, más puntos de fallo, una ventana de hasta 5 minutos al revocar sesiones y una superficie nueva de ataque (la caché sin firmar).

## Qué falta

**Obligatorio antes de producción, si Redis se queda**

1. Que falle al arrancar si faltan `REDIS_CACHE_URL` o `REDIS_SECURITY_URL` en producción.
2. Que producción rechace la contraseña de ejemplo `redis_dev_password`.
3. Revisar `TRUST_PROXY_HOPS` según el proxy real.
4. Probar la caída y la recuperación de Redis en un entorno real.
5. Purgar periódicamente `login_attempts`.

**Recomendado** 6. Firmar el contexto de autenticación (HMAC con otra clave) y usar JSON en lugar de V8. 7. Una credencial y un usuario por uso, con mínimo privilegio. 8. Alertas de memoria y de errores del cortacircuitos, y revisar `SLOWLOG`. 9. Proteger `/health/ready`, que hoy es público y sin límite.

**A largo plazo** 10. TLS si Redis o la API salen del host. 11. Agrupar IPv6 por prefijo.

## Decisión pendiente

| Camino                           | Qué implica                                                                                                                            |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Terminarlo y hacerlo obligatorio | Aplicar los puntos 1 a 5. Tiene sentido si se prevén varias instancias o más usuarios.                                                 |
| Simplificar                      | Usar solo el limitador en Postgres y quitar la caché, hasta que una medición lo justifique. Menos piezas y menos superficie de ataque. |

**Antes de decidir conviene medir:** revisar la tasa de aciertos que ya registra la aplicación, ejecutar `redis-cli info memory` en cada instancia y correr una prueba de carga con tráfico parecido al real, con y sin Redis.

## Referencias

- Plan y tareas: `specs/features/platform-security/`.
- Código: `app/src/database/redis/`, `app/src/config/throttle.ts` y `app/src/config/rate-limits.ts`.
- Hallazgos de la auditoría relacionados: [`docs/security-audit/`](../security-audit/README.md) (límites de tasa y Redis opcional, contexto sin firmar, revocación con caché, `/health/ready`, endurecimiento del compose y observabilidad).
- Estado general del backend: [`estado del backend`](22-12-2026-estado-del-backend.md).
