# ADR-003: Puertos compartidos, Zod y permisos de la autenticación para IES y periodos

- **Estado:** Aceptada
- **Fecha:** 2026-12-11
- **Sustituye:** ADR-001 y el punto 1 de ADR-002.
- **Contexto:** HU-01 y HU-05 se escribieron antes de que existieran la autenticación (HU-23), la estructura de referencia de HU-06 y la decisión sobre la librería de validación. Cada módulo definió sus propios puertos con símbolos, validaba a mano y recibía un actor opcional, de modo que una petición sin actor se trataba como si tuviera permiso.
- **Decisión:**
  1. Validar todas las entradas con Zod mediante `StandardSchemaValidationPipe`; los schemas también describen las respuestas en OpenAPI. Se retira `class-validator`.
  2. Definir en `src/common` los puertos compartidos como clases abstractas, que sirven a la vez de tipo y de token de inyección: `TransactionRunner`, `AuditLogger` y `EventPublisher`. `CommonModule` los enlaza a adaptadores en memoria o sin efecto hasta que los módulos persistan en Prisma.
  3. Tomar el usuario de `@CurrentUser()` y declarar los permisos con `@RequirePermission(...)`; el alcance por IES se comprueba con `ScopeService.assertIesAccess`, que responde `404` fuera del alcance.
  4. Publicar las rutas bajo `/api/v1` como el resto de la API.
- **Consecuencias:**
  - Una petición sin sesión recibe `401` y una sin permiso `403`; ya no hay rutas abiertas por omisión.
  - Para persistir en Prisma basta con implementar los repositorios y sustituir los adaptadores en `CommonModule` y en cada módulo.
  - Las rutas cambian de `/api/ies` y `/api/periodos` a `/api/v1/ies` y `/api/v1/academic-periods`.
