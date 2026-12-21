# Tareas y decisiones

## Commit 1: hallazgos de la auditoría

Hecho: H-01, H-02, H-03, H-04, H-05, H-06, H-07, H-10, H-12, H-13 y H-14.

## Commit 2: Redis

- [x] Dos instancias en el compose (versión fija, sin puertos, ACL, healthchecks, límites de memoria).
- [x] Módulo `database/redis` con `node-redis`: timeouts, sin cola offline, circuit breaker, cierre.
- [x] Límite de login (ventana deslizante en Lua) con respaldo en PostgreSQL; límite general compartido.
- [x] Cachés de tablero, catálogo, modelos de calificación y contexto de autenticación.
- [x] Idempotencia de la importación en PostgreSQL.
- [x] Estado en `/health/ready`, pruebas con Redis y PostgreSQL reales y prueba del compose completo
      en un proyecto aparte, incluida la caída de Redis.

### Diferencias con el plan

- Sin caché Redis de resultados idempotentes: basta PostgreSQL.
- Sin comprobación directa en PostgreSQL para operaciones sensibles: la invalidación ocurre antes del
  cambio, así que la sesión en caché nunca es anterior a él.
- Al caer Redis, el respaldo de login empieza sin los fallos ya contados en Redis: como máximo una
  ventana extra (3 intentos) por caída.
- La concurrencia hacia PostgreSQL sin caché la limita el pool de conexiones, sin un límite propio.
- El avance de la importación no va en la transacción de cada fila: si el proceso cae entre ambas, el
  reintento informa esa fila como correo duplicado.
- Las listas cacheadas que no se invalidan (catálogo, tablero) cambian al vencer su TTL.
- Observabilidad solo por logs y `/health/ready`; sin alertas ni `SLOWLOG` revisado.
- Sin TLS: Redis solo es accesible dentro de la red del compose.
- El compose ya no define `REDIS_HOST` ni `REDIS_PORT`. La exportación de reportes (`specs/features/reports`)
  los nombra para BullMQ: cuando se haga, debe usar `redis-security` con prefijo `bdv:` y revisar que
  la ACL (`-@dangerous`) admita sus comandos.

## Decisiones tomadas al implementar

- El bloqueo por correo permite que alguien bloquee la cuenta de otra persona 15 minutos. Se acepta: es
  el costo del límite pedido.
- IPv6 se escribe de forma canónica; no se agrupa por prefijo.
- El frontend recibe `415` si envía el login como formulario y `429` al superar los límites.

## Desviaciones y pendientes

- H-09 (auditoría en la transacción): los módulos de negocio ya auditan dentro de su transacción. La
  gestión de usuarios sigue auditando después: escribe con el adaptador de better-auth, cuya transacción
  no incluye escrituras de Prisma. Resolverlo exige reescribir ese DAO.
- H-08 (CI sin ejecutar): depende del administrador de la organización.
- H-11 (quién lee los modelos de calificación): falta la decisión funcional.
