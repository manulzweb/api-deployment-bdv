# Plan: seguridad y Redis en producción

## Estrategia de implementación

- Rama: `fix/security-audit`.
- Rama destino: `develop`.
- Un único PR con dos commits.
- Implementación individual.
- PostgreSQL permanece como única fuente de verdad.
- No introducir servicios ni dependencias innecesarias.
- No realizar push ni abrir el PR sin autorización.

## Commit 1: corrección de hallazgos de seguridad

`fix(security): resolve security audit findings`

### 1. Autenticación y protección contra fuerza bruta

- Fallos por correo normalizado: 3 cada 15 minutos; un ingreso correcto reinicia ese contador.
- Fallos por IP: 30 cada 15 minutos; activan un retardo progresivo, no bloquean a toda la universidad.
- Peticiones de login por IP: 300 cada 15 minutos. Peticiones autenticadas: 120 por minuto y usuario.
- Los ingresos correctos no suman fallos; los intentos simultáneos se cuentan de forma atómica.
- Umbrales configurables, ajustados con pruebas de carga.
- Aplicar la misma política a todas las rutas de autenticación, incluyendo `/api/auth/sign-in/email` y sus equivalentes bajo el prefijo configurado.
- Evitar que las distintas rutas permitan eludir o duplicar los contadores.
- Responder `429 Too Many Requests` y proporcionar `Retry-After`.
- Evitar la enumeración de usuarios mediante respuestas genéricas.
- Registrar intentos fallidos y bloqueos sin almacenar credenciales.

### 2. Gestión segura de sesiones

- Revocar todas las sesiones después de restablecer la contraseña.
- Revocar las sesiones cuando un usuario sea desactivado.
- Invalidar los datos asociados cuando cambien el rol, correo, contraseña o permisos.
- Verificar la versión instalada de Better Auth y sus avisos de seguridad.
- Ninguna caché de autenticación puede aceptar una sesión revocada.
- Mantener las sesiones persistidas en PostgreSQL.

### 3. IP real y reverse proxy

- Configurar `trust proxy` únicamente para proxies confiables.
- Configurar Better Auth para utilizar la misma estrategia de identificación de IP.
- No confiar directamente en cabeceras `X-Forwarded-For` enviadas por clientes.
- Normalizar direcciones IPv4 e IPv6.
- Verificar mediante pruebas que no sea posible evadir los límites modificando cabeceras HTTP.

### 4. Variables de entorno y secretos

- Validar las variables de entorno durante el arranque.
- Rechazar secretos de ejemplo en producción.
- Validar URLs, credenciales, puertos, TTL y límites.
- No registrar contraseñas, tokens ni cadenas de conexión completas.
- Actualizar `.env.example` sin incluir credenciales reales.
- Impedir el arranque cuando exista una configuración crítica inválida.

### 5. Infraestructura y PostgreSQL

- No exponer directamente la API a Internet.
- Publicar el puerto únicamente en `127.0.0.1` cuando el reverse proxy se ejecute en el mismo host.
- Si el proxy comparte la red Docker, evitar publicar el puerto innecesariamente.
- Separar el usuario de migraciones del usuario utilizado por la aplicación.
- El usuario de ejecución no debe tener permisos DDL, superusuario ni creación de roles.
- Mantener las operaciones de auditoría asociadas a escrituras exitosas dentro de la misma transacción de negocio.
- Registrar intentos de seguridad fallidos independientemente de las transacciones revertidas.

### 6. Validaciones y arquitectura

- Aceptar únicamente JSON en las rutas de login por correo y contraseña.
- Revisar la seguridad del endpoint `update-user`.
- Impedir modificaciones no autorizadas de roles, estados, permisos y campos sensibles.
- Verificar la conectividad con PostgreSQL.
- Mover las consultas de `dashboard` y `audit` a sus correspondientes DAO.
- Mantener las responsabilidades entre controladores, servicios y DAO.
- No modificar las reglas de acceso a los modelos de calificación hasta resolver H-11.

---

## Commit 2: integración de Redis en producción

`feat(redis): implement distributed rate limiting and resilient caching`

### 1. Infraestructura Redis

Configurar preferiblemente dos servicios independientes:

**Redis Cache**

- Almacenar exclusivamente datos reconstruibles desde PostgreSQL.
- Política de evicción `allkeys-lfu`.
- Persistencia desactivada.
- TTL obligatorio para todas las entradas.

**Redis Security**

- Almacenar contadores distribuidos de seguridad.
- Política de evicción `noeviction`.
- Habilitar AOF con `appendfsync everysec`.
- Configurar volumen persistente.
- Establecer alertas por consumo de memoria y errores de escritura.

Para ambos servicios:

- Utilizar una versión estable, soportada y fijada explícitamente.
- No utilizar la etiqueta `latest`.
- Configurar límites de memoria en Docker y Redis.
- Mantener Redis en una red privada.
- No publicar el puerto 6379.
- Habilitar autenticación mediante ACL.
- Deshabilitar el acceso del usuario predeterminado si no es necesario.
- Restringir comandos administrativos mediante ACL.
- Impedir que el usuario de la aplicación ejecute `FLUSHALL`, `FLUSHDB`, `CONFIG`, `KEYS` y otros comandos innecesarios.
- Habilitar healthchecks autenticados.
- Utilizar TLS cuando Redis y la API se comuniquen a través de redes no confiables.

### 2. Integración con NestJS

Implementar un módulo de infraestructura Redis reutilizable mediante inyección de dependencias.

Responsabilidades:

- Administración de conexiones.
- Serialización y deserialización.
- Operaciones atómicas.
- Manejo de TTL.
- Invalidación.
- Reconexión.
- Observabilidad.
- Manejo de errores y contingencias.

Utilizar preferiblemente `node-redis`, salvo que exista una dependencia previa que justifique utilizar `ioredis`.

Configuración inicial:

- Una conexión singleton por instancia y proceso.
- Timeout de conexión de 2 segundos.
- Presupuesto de espera por operación de 200 ms.
- Reconexión con backoff exponencial y jitter.
- Desactivar offline queue.
- No reintentar automáticamente operaciones cuyo resultado sea incierto y puedan producir efectos duplicados.
- Circuit breaker para evitar solicitudes repetitivas a una instancia caída.
- Cierre ordenado mediante los hooks de NestJS.

No crear una conexión Redis por cada petición HTTP.

### 3. Convenciones de claves

Utilizar namespaces explícitos y versionados:

```text
bdv:prod:v1:security:login:ip:{ipHash}
bdv:prod:v1:security:login:email:{emailHash}
bdv:prod:v1:security:ratelimit:{scope}:{identifier}

bdv:prod:v1:cache:dashboard:{scope}:{filtersHash}
bdv:prod:v1:cache:catalog:{name}:{scope}:{version}
bdv:prod:v1:cache:grading-model:{scope}:{version}
bdv:prod:v1:cache:user:{userId}
```

- Separar claves de producción, desarrollo y pruebas.
- Utilizar HMAC para identificadores sensibles como correos, IP y tokens de sesión.
- Canonicalizar filtros antes de calcular su hash.
- Limitar la longitud de claves.
- No almacenar credenciales ni tokens de autenticación en texto plano.
- No utilizar `KEYS` para localizar entradas.
- Preferir invalidación directa o versionado de namespaces.
- Reservar `SCAN` para tareas administrativas controladas.

### 4. Rate limiting distribuido

Para el login, utilizar Sliding Window Log mediante sorted sets y scripts Lua atómicos.

Para peticiones generales, utilizar Sliding Window Counter, salvo que las necesidades del endpoint justifiquen otro algoritmo.

Requisitos:

- Compartir los límites entre todas las réplicas de la API.
- Ejecutar verificación, incremento y expiración atómicamente.
- Utilizar el reloj del servidor Redis.
- Mantener TTL para todos los contadores.
- Aplicar límites independientes por IP y correo.
- Mantener reglas específicas para endpoints sensibles.
- Evitar duplicar los límites entre Better Auth y los guards de NestJS.
- Verificar que las solicitudes concurrentes no puedan superar los límites establecidos.

Los límites deben sobrevivir a reinicios de la API. La persistencia de Redis debe minimizar la pérdida de contadores ante reinicios del propio servidor.

### 5. Caché del dashboard

Implementar Cache-Aside:

1. Autenticar y autorizar al usuario.
2. Resolver su ámbito de acceso.
3. Construir la clave correspondiente.
4. Consultar Redis.
5. Si no existe, consultar PostgreSQL mediante el DAO.
6. Almacenar el resultado con TTL.
7. Retornar la respuesta.

TTL inicial: 60 segundos.

La clave debe incluir:

- Identificador del usuario.
- Rol.
- IES o ámbito de acceso efectivo.
- Período académico, cuando corresponda.
- Hash de filtros normalizados.
- Versión del namespace.

Nunca confiar en el identificador de IES proporcionado por el frontend sin verificar los permisos correspondientes.

Prevenir Cache Stampede mediante deduplicación de consultas concurrentes y TTL jitter dentro del límite máximo de antigüedad permitido.

### 6. Caché de catálogos y modelos de calificación

Aplicar Cache-Aside con invalidación explícita.

- Catálogos: TTL inicial de 15 minutos.
- Modelos de calificación: TTL inicial de 10 minutos.
- Invalidar después de confirmar la transacción PostgreSQL.
- Invalidar en creaciones, modificaciones y eliminaciones.
- Utilizar versionado de claves cuando existan múltiples variantes de filtros.
- Evitar que una lectura concurrente repueble una entrada invalidada mediante comprobación de versión.
- Mantener un TTL máximo como respaldo ante errores de invalidación.
- Aplicar jitter para evitar expiraciones masivas simultáneas.

Los modelos de calificación deben mantener sus reglas actuales de autorización hasta resolver H-11.

### 7. Sesiones y caché del contexto de autenticación

PostgreSQL sigue siendo la autoridad; Redis atiende la validación habitual.

Cachear: sesión, usuario, rol, estado, IES, vencimiento de la sesión y fecha de carga.
Los permisos se derivan del rol.

- Primera petición: consultar PostgreSQL y guardar el contexto.
- Cada uso renueva 30 segundos; máximo 5 minutos desde la carga.
- Nunca más allá del vencimiento real de la sesión.
- Las operaciones especialmente sensibles comprueban PostgreSQL directamente.

Invalidar al cerrar sesión, cambiar contraseña, correo, rol o IES, desactivar o revocar.

Sin carreras ni datos viejos:

- Cada usuario tiene una versión en Redis; la entrada solo vale si coincide.
- El cambio marca al usuario antes de la transacción y sube la versión al confirmar.
- Si Redis no permite marcar, se consulta PostgreSQL y, al reconectar, se descarta toda la caché.
- Un fallo entre confirmar y subir la versión mantiene la marca: se sigue consultando la base.

Implementación: la API valida el JWT con sus propios `SessionDao` y `UserDao`, así que la caché va
ahí. `secondaryStorage` de Better Auth no cubre ese camino ni los borrados directos por SQL.

### 8. Idempotencia de la importación masiva

Implementar la garantía de idempotencia en PostgreSQL. Redis será únicamente una optimización opcional.

Mantener la cabecera:

```http
Idempotency-Key: <uuid>
```

Inicialmente será opcional por compatibilidad, pero el frontend deberá enviarla siempre en las importaciones.

La clave se debe generar una vez por operación lógica y reutilizarse en todos sus reintentos.

Persistir:

- Identificador de la operación.
- Clave de idempotencia.
- Usuario.
- Ámbito institucional.
- Hash SHA-256 del archivo y parámetros relevantes.
- Estado.
- Código HTTP de respuesta.
- Resultado mínimo necesario para reproducir la respuesta.
- Fecha de creación y expiración.

Estados:

```text
PROCESSING
COMPLETED
FAILED
```

Comportamiento:

- Primera solicitud: registrar y ejecutar la operación.
- Misma clave y mismo contenido completado: devolver el resultado original.
- Misma clave durante procesamiento: devolver HTTP 409.
- Misma clave con contenido diferente: devolver HTTP 422.
- Clave inválida: devolver HTTP 400.
- Solicitud sin clave: mantener el comportamiento actual, sin garantía de idempotencia.

Establecer una restricción única por ámbito, usuario, operación y clave.

La reserva inicial debe ser visible para las solicitudes concurrentes. La importación y el registro de su finalización deben confirmarse dentro de la misma transacción de negocio, siempre que la estructura actual de importación lo permita.

Implementar recuperación de registros `PROCESSING` abandonados, utilizando los mecanismos de coordinación existentes en PostgreSQL.

No permitir que una operación activa expire y sea ejecutada nuevamente.

Retener los resultados completados durante 24 horas y limpiar los registros vencidos mediante un proceso controlado.

La caída de Redis nunca debe provocar la pérdida de esta garantía.

### 9. Estrategias de contingencia

**Caída de Redis Cache**

- Consultar directamente PostgreSQL.
- No interrumpir las operaciones normales.
- Limitar consultas concurrentes para proteger la base de datos.
- No utilizar una caché local de datos sensibles que pueda quedar desactualizada.

**Caída de Redis Security**

- Mantener el rate limiting de autenticación mediante un respaldo atómico en PostgreSQL, si está implementado.
- En ausencia de dicho respaldo, devolver HTTP 503 en operaciones sensibles afectadas.
- Permitir rate limiting local conservador únicamente en endpoints no críticos.
- No omitir silenciosamente controles de seguridad.

**Sesiones**

- Continuar validando las sesiones mediante PostgreSQL.
- No aceptar sesiones que no puedan verificarse.

**Importación masiva**

- Continuar operando con idempotencia en PostgreSQL cuando se proporcione la clave.

**Recuperación de Redis**

- Reconectar automáticamente.
- Recuperar el funcionamiento normal sin reiniciar la API.
- Evitar reiniciar ventanas de seguridad de forma insegura al volver del almacenamiento de contingencia.
- No reproducir automáticamente comandos pendientes.
- Registrar las transiciones entre estado saludable, degradado y recuperado.

### 10. Observabilidad

Registrar y monitorizar:

- Estado de las conexiones Redis.
- Latencia de comandos.
- Cache hits y misses.
- Cache hit ratio.
- Uso de memoria.
- `evicted_keys`.
- `expired_keys`.
- Errores por falta de memoria.
- Reconexiones.
- Timeouts.
- Activaciones del circuito de contingencia.
- Peticiones bloqueadas.
- Conflictos de idempotencia.
- Errores de persistencia.

Configurar SLOWLOG con acceso restringido.

No utilizar correos, IP, tokens o identificadores individuales como etiquetas de métricas de alta cardinalidad.

Separar los indicadores de:

- Liveness de la API.
- Readiness.
- Estado de PostgreSQL.
- Estado de Redis Cache.
- Estado de Redis Security.

La pérdida de una caché opcional no debe provocar reinicios continuos del backend.

### 11. Pruebas obligatorias

Utilizar Vitest y Testcontainers con Redis y PostgreSQL reales.

Verificar:

- Tres fallos por correo y bloqueo del cuarto intento; los ingresos correctos no suman.
- 30 fallos por IP activan el retardo; 300 peticiones por IP, el límite.
- Manipulación de `X-Forwarded-For`.
- Acceso directo a endpoints de Better Auth.
- Rate limiting concurrente.
- Rate limiting entre dos instancias de la API.
- Reinicio de Redis y de la API.
- Saturación de memoria.
- Aislamiento de caché entre usuarios, roles e IES.
- Expiración e invalidación de catálogos.
- Condiciones de carrera durante invalidaciones.
- Revocación de sesiones.
- Cambio de rol con una entrada cacheada.
- Expiración deslizante y absoluta del contexto; revocación con Redis caído o recién recuperado.
- Importaciones simultáneas con la misma clave.
- Reutilización de claves con archivos diferentes.
- Caída después del commit PostgreSQL y antes de enviar la respuesta HTTP.
- Recuperación de operaciones abandonadas.
- Caída de Redis durante una importación.
- Comportamiento degradado y recuperación automática.
- ACL y rechazo de conexiones no autorizadas.

### 12. Documentación y cierre

Todo lo de este plan y sus cambios queda en la documentación del repositorio, en español:

- Este plan completo, con las decisiones tomadas, sus motivos y las pendientes.
- Cada ajuste o desviación durante la implementación, en el mismo commit que la provoca.
- Las specs de cada función afectada en `specs/` y las decisiones en `specs/decisions/`.
- Lo que quede sin hacer o fuera del alcance, con su razón.
- El PR no se da por terminado si la documentación no coincide con el código.

Actualizar:

- OpenAPI.
- `.env.example`.
- Docker Compose.
- Changelog.
- Documentación de arquitectura.
- Variables de configuración Redis.
- Contrato de idempotencia para frontend.
- Procedimientos de diagnóstico y recuperación.

Ejecutar todos los quality gates disponibles localmente.

Mantener H-08 pendiente hasta que el administrador de la organización habilite la ejecución correspondiente de CI.

## Fuera del alcance

- Redis Cluster.
- Redis Sentinel.
- BullMQ.
- Migración de colas PostgreSQL.
- Migración de bloqueos de negocio PostgreSQL.
- Redis como fuente de verdad.
- Cambios funcionales no relacionados con la auditoría.
- Resolución de H-11 sin decisión funcional.
- Push o creación del PR sin autorización.

| Recurso                                   |         TTL | Estrategia                 |
| ----------------------------------------- | ----------: | -------------------------- |
| Fallos de login por correo (3)            |  15 minutos | Sliding window log         |
| Fallos de login por IP (30)               |  15 minutos | Sliding window log         |
| Peticiones de login por IP (300)          |  15 minutos | Sliding window counter     |
| Peticiones por usuario (120)              | 60 segundos | Sliding window counter     |
| Dashboard                                 | 60 segundos | Cache-aside                |
| Catálogos                                 |  15 minutos | Cache-aside + invalidación |
| Modelos de calificación                   |  10 minutos | Cache-aside + invalidación |
| Contexto de autenticación                 | 30 segundos | Sliding TTL                |
| Antigüedad máxima del contexto            |   5 minutos | Hard TTL                   |
| Idempotencia                              |    24 horas | PostgreSQL                 |
| Caché opcional de resultados idempotentes |   5 minutos | Redis                      |
