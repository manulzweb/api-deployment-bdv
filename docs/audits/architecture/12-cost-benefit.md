# 12. Costo y beneficio

Horas, archivos y retorno son **estimaciones**, no mediciones.

| Propuesta                                               | Horas | Complejidad | Archivos   | Riesgo     | Depende de                       | Corto plazo           | Largo plazo          | Retorno  |
| ------------------------------------------------------- | ----- | ----------- | ---------- | ---------- | -------------------------------- | --------------------- | -------------------- | -------- |
| **Inmediatamente**                                      |       |             |            |            |                                  |                       |                      |          |
| ARCH-015 y parte de 020                                 | 3-5   | Baja        | 3-5        | Bajo       | Minutos de CI o runner propio    | Línea base            | Protege el resto     | Muy alto |
| ARCH-001 y 002(a) vistas y cierre                       | 4-7   | Baja        | 3-5        | Bajo       | -                                | Sin bloqueos          | Aislamiento          | Muy alto |
| ARCH-007 copias, ensayo, RPO y RTO                      | 7-9   | Baja        | 3-5        | Bajo       | Servidor de prueba y entidad     | Copias fiables        | Recuperación probada | Muy alto |
| ARCH-004 semestre                                       | 3-5   | Baja        | 4-6        | Bajo-medio | Avisar al frontend               | Datos correctos       | Confianza            | Muy alto |
| ARCH-003 fichas con revisión periódica                  | 8-14  | Media       | 6-10       | Bajo       | -                                | Universidades grandes | Se recupera solo     | Muy alto |
| ARCH-008 y 011                                          | 4-6   | Baja        | 6-9        | Bajo       | -                                | Fallos visibles       | Alcance seguro       | Alto     |
| ARCH-002(b, c) aislamiento y aviso de datos incompletos | 8-14  | Media       | 6-10       | Bajo-medio | 001                              | Altas sin corte       | Aislamiento          | Muy alto |
| ARCH-023 segundo factor, antes de abrir a producción    | 16-24 | Media       | 6-10       | Medio      | Recuperación definida y frontend | Protege ADMIN         | Alto                 | Alto     |
| **Siguiente ciclo**                                     |       |             |            |            |                                  |                       |                      |          |
| ARCH-013 medir                                          | 4-8   | Media       | Solo guion | Bajo       | 003                              | Capacidad conocida    | Decidir con datos    | Alto     |
| ARCH-005, 006 y 018                                     | 11-20 | Media       | 8-14       | Medio      | Negocio                          | Avisos                | Reglas claras        | Alto     |
| ARCH-016 y 017 con servicios reales                     | 20-30 | Media       | 6-12       | Ninguno    | -                                | Confianza             | Menos errores        | Alto     |
| ARCH-009, 012 y 027                                     | 15-25 | Media       | 10-18      | Medio      | better-auth                      | Evidencia             | Trazabilidad         | Medio    |
| ARCH-010, 014 y 022                                     | 7-16  | Media       | 5-8        | Medio      | Frontend                         | Menos superficie      | Política única       | Medio    |
| ARCH-019                                                | 8-12  | Media       | 40-60      | Bajo       | -                                | Poco                  | Alto                 | Medio    |
| ARCH-021                                                | 6-10  | Baja        | 10-20      | Ninguno    | -                                | Guías correctas       | Mejor plan           | Medio    |
| **Cuando haga falta**                                   |       |             |            |            |                                  |                       |                      |          |
| Tabla de trabajos para la apertura                      | 16-24 | Alta        | 8-12       | Medio      | 003 insuficiente                 | -                     | Durabilidad          | Bajo hoy |
| Almacenamiento tipo S3                                  | 16-24 | Media       | 4-6        | Medio      | Segundo servidor                 | -                     | Varias API           | Bajo hoy |
| Antivirus (ARCH-024)                                    | 16-24 | Media       | 4-6        | Bajo       | Riesgo real                      | -                     | Medio                | Medio    |

**Mantener:** esquema por universidad, DAO abstractos, reglas puras, `risk_jobs`, separación API/worker, `common/`, `database/` y los DTO pequeños.

**Descartar:** microservicios, CQRS, Event Sourcing, DDD táctico, hexagonal estricta, `domains/`, Dependency Cruiser, oasdiff y un `AGENTS.md` por módulo.

## Decisiones de estructura

| Decisión                             | Problema que resuelve      | ¿Evidencia?                   | Beneficio         | Costo | Riesgo                     | Más sencillo                             | Cuándo                        |
| ------------------------------------ | -------------------------- | ----------------------------- | ----------------- | ----- | -------------------------- | ---------------------------------------- | ----------------------------- |
| `modules/` a `domains/`              | Encontrar código           | No; 24 carpetas legibles      | Agrupación visual | Alto  | Historial y ramas abiertas | Mapa de dominios                         | Nunca, salvo equipos por área |
| Agrupar por contexto                 | Igual                      | No                            | Igual             | Alto  | Igual                      | Igual                                    | Después, si crece mucho       |
| Reorganizar `common/`                | Cajón de sastre            | No                            | Mínimo            | Medio | Bajo                       | Mover 2 puertos y 2 archivos de prueba   | Al tocarlos                   |
| Separar `database/` de Redis y colas | Mezcla                     | No; ya son módulos distintos  | Nombre            | Bajo  | Bajo                       | Nada                                     | Nunca                         |
| Centralizar infraestructura          | Dispersión                 | No                            | Mínimo            | Medio | Bajo                       | Nada                                     | Nunca                         |
| Adaptadores dentro de su módulo      | Cohesión                   | Sí, funciona                  | Conservarla       | 0     | 0                          | -                                        | Mantener                      |
| Estructura interna estándar          | Navegar                    | Ya la vigila un script        | Conservarla       | 0     | 0                          | -                                        | Mantener                      |
| Separar reglas y aplicación          | Probar reglas              | Ya hecho; quedan pocas en DAO | Claridad          | Bajo  | Bajo                       | Mover al tocarlas                        | Después                       |
| Contratos públicos entre módulos     | Fugas internas             | Sí, unas 18 importaciones     | Límite real       | Bajo  | Bajo                       | Regla en pruebas, sin `index.ts`         | Siguiente ciclo               |
| Pruebas de límites                   | Degradación                | Sí, ARCH-020                  | Alto              | Bajo  | Ninguno                    | Tres reglas                              | Ahora                         |
| Reorganizar API y worker             | Mezcla de procesos         | No                            | Ninguno           | Medio | Medio                      | Nada                                     | Nunca                         |
| Consolidar documentación             | Datos contradictorios      | Sí, ARCH-021                  | Alto              | Medio | Ninguno                    | Corregir lo falso                        | Siguiente ciclo               |
| `AGENTS.md` por dominio              | Contexto para IA           | No                            | Poco              | Medio | Más copias                 | Una nota donde haya una trampa           | Nunca                         |
| Vertical slices                      | Funciones complejas        | No                            | Dudoso            | Alto  | Medio                      | Servicios por caso de uso, ya existentes | Nunca                         |
| Hexagonal donde se justifique        | Cambiar proveedor o probar | Sí, y ya existe               | Conservarla       | 0     | 0                          | -                                        | Mantener                      |
