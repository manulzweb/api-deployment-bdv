# Reglas del repositorio — Beca de tu Vida (bdv-backend)

Reglas para cualquier persona o agente de IA que trabaje en este repositorio. El detalle está en `specs/` (empieza por `specs/constitution.md` y `specs/architecture.md`); aquí está lo que no se negocia.

## 1. Alcance del trabajo

- Haz solo lo que se pidió. Corregir calidad no es implementar historias: no completes el trabajo de una HU que tiene dueño (por ejemplo, la persistencia de HU-01 o HU-05) aunque una auditoría lo señale.
- Si una corrección exige trabajo de otra historia, déjalo en una rama aparte sin PR (como `feature/prisma-persistence-ies-periods`) y avisa a quien la lleva.
- No marques como hechas en `specs/` tareas de otras historias.
- Antes de cambiar el contrato de la API (formato de campos, códigos de respuesta, rutas), pregunta.

## 2. Idioma

- **En inglés:** código, identificadores, rutas, campos de la API, mensajes de error, textos al usuario final, Swagger y comentarios.
- **En español:** `docs/` (incluye changelog y auditorías), `specs/` y este archivo.

## 3. Estructura (como fleet-core-api)

La raíz solo tiene infraestructura y documentación (`docker-compose.yml`, `.github/`, `docs/`, `specs/`, `ai/`). El proyecto Node está en `app/`: `package.json`, configuraciones, `src/`, `test/`, `prisma/` y `scripts/`. En `ai/`, `docs/` y `specs/`, las rutas de código (`src/…`, `test/…`, `prisma/…`, `scripts/…`) son relativas a `app/`.

```text
src/
├── common/      piezas compartidas, por tipo: decorators/, dto/, entities/, enums/,
│                guards/, interceptors/, ports/, schemas/, utils/
├── config/      configuración: swagger, throttle, csrf, password-reset…
├── database/    Prisma: cliente público, clientes por IES y transacciones
├── modules/     un módulo por funcionalidad
└── generated/   clientes de Prisma (no se editan a mano)
```

Un módulo contiene lo que necesita:

```text
ies/
├── ies.controller.ts
├── ies.module.ts
├── ies.service.ts      (o services/ si son varios)
├── ies.types.ts        entidades del dominio
├── dao/                ies.dao.ts (abstracta) e implementaciones
├── dto/                tipos z.infer de entrada y respuesta
├── mapper/             ies.mapper.ts: entidad → DTO de respuesta
├── rules/              reglas puras (opcional)
└── schemas/            esquemas Zod
```

- `common/` nunca importa de `modules/`. Si necesita algo de un módulo, declara un puerto (clase abstracta) en `common/ports/`.
- Los módulos no tienen `decorators/`, `enums/`, `guards/`, `interceptors/` ni `filters/`: esas piezas van en `common/`.
- `npm run check:structure` lo comprueba en CI.

## 4. Capas y responsabilidades

- **Controller:** solo HTTP. Declara la ruta, el permiso (`@RequirePermission`, `@Can.Anyone()` o `@Public()`) y Swagger; llama al servicio y responde con el mapper. Sin reglas de negocio ni acceso a DAO, Prisma o `src/database`.
- **Service:** reglas de negocio, alcance del usuario (`ScopeService`), transacciones (`TransactionRunner`), bitácora y eventos. Devuelve entidades, no DTO. No depende de objetos de Express.
- **DAO:** la capa de datos se llama DAO, no repository. Archivo `dao/<entidad>.dao.ts`, clase abstracta `<Entidad>Dao` como token de inyección e implementación concreta (`InMemory<Entidad>Dao`, `Prisma<Entidad>Dao`…). Sin reglas de negocio; no importa servicios ni controladores.
- **Mapper:** funciones puras en un objeto (`IesMapper.toResponse`) que convierten la entidad en el DTO de respuesta (fechas en ISO 8601, solo campos públicos). No importa Nest, servicios, DAO ni `src/database`.
- **Schemas y DTO:** solo Zod (`z.strictObject` para la entrada). Los DTO son `z.infer<typeof schema>`. Prohibidos `class-validator` y `class-transformer`. Los esquemas no importan Nest, servicios ni DAO.

## 5. Endpoints (REST nivel 2)

Usamos los niveles 0, 1 y 2 de REST (recursos, verbos HTTP y códigos de estado). No usamos HATEOAS.

### Rutas

- Todo cuelga de `/api/v1`. Solo `/health` queda fuera.
- La ruta nombra un recurso: sustantivo en plural y en kebab-case (`/academic-periods`, `/audit-entries`). Nada de verbos en la ruta.
- Un subrecurso cuelga de su dueño: `/academic-periods/:periodId/ies/:iesId`.
- Los filtros van en la query, no en la ruta: `/audit-entries?studentId=…`, no `/audit/student/:id`.
- Nunca pongas un nombre fijo donde va un id (`/programs/kpis` se lee como un id): crea un recurso propio (`/program-stats`).

### Verbos y códigos

| Acción               | Verbo y ruta                                                       | Responde                                                          |
| -------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------- |
| Listar               | `GET /recursos`                                                    | `200` con `{ data, meta }`                                        |
| Leer uno             | `GET /recursos/:id`                                                | `200`                                                             |
| Crear                | `POST /recursos`                                                   | `201` y cabecera `Location` (la pone `LocationHeaderInterceptor`) |
| Editar               | `PATCH /recursos/:id` (parcial)                                    | `200`                                                             |
| Cambiar estado libre | `PATCH /recursos/:id/status` con `{ status, reason }`              | `200`                                                             |
| Flujo con reglas     | `POST /recursos/:id/<acción>` (`open`, `close`, `request-closure`) | `200`                                                             |
| Sin cuerpo           | —                                                                  | `204` (por ejemplo, `logout`)                                     |

- No usamos `DELETE`: una baja es un cambio de estado y la bitácora conserva el registro.
- Errores: `400` validación, `401` sin sesión, `403` sin permiso, `404` no existe o está fuera del alcance (nunca `403` en ese caso), `409` conflicto de estado o duplicado, `413` archivo grande.

### Listas

- Toda lista se pagina con `page` y `limit` (máximo 100) y responde `{ data, meta }`.
- Esquema: `pageResponseSchema(item)` de `common/schemas/page.schema.ts`. El DAO devuelve `{ data, total }` y el servicio arma la página con `toPage`.

### Swagger

- Cada ruta lleva `@ApiOperation` y la respuesta de éxito con `standardSchema`.
- No documentes a mano el `401`, el `403` ni el cuerpo de error: el `401` y el esquema `ApiError` de los `4xx` los añade `config/openapi-errors.ts`, y el `403` lo añade `@RequirePermission`.
- Si cambias una ruta o un esquema, regenera `docs/openapi.json`.

## 6. Buenas prácticas de código

### Cláusulas de guarda

Descarta primero los casos inválidos, del problema más general al más específico, cada uno con su `return` o su `throw`. El camino normal va al final, sin anidar.

```ts
const session = await this.sessions.findById(sessionId);
if (!session) return null; // 1. no hay sesión
if (session.userId !== userId) return null; // 2. es de otra persona
if (session.expiresAt.getTime() <= Date.now()) return null; // 3. venció

return buildUser(session); // camino normal
```

- No uses `else` después de un `return` o un `throw`. Evita `else if` en cadena: usa guardas, un `switch` exhaustivo o un mapa.
- Nada de `if` anidados en tres niveles ni de ternarios dentro de ternarios.
- Para reglas de negocio, usa funciones guardianas `assertX(...)` que solo lanzan (`assertCoherentCalendar`, `assertNotClosedForIes`).

### Funciones y nombres

- Una función hace una sola cosa. Si pasa de unas 30 líneas y no es configuración declarativa o una plantilla, divídela en pasos con nombre.
- Máximo 3 o 4 parámetros; si son más, agrúpalos en un objeto.
- Nombres que digan qué hacen: `getEffectiveDeadline`, `canWriteGrades`, `restrictToScope`.
- Estados, roles y permisos son enums de `common/enums`, nunca cadenas sueltas.

### Valores, tipos y código muerto

- Sin valores mágicos: constantes con nombre (`RESET_LINK_TTL_MINUTES`, `COHORT_YEAR_RANGE`, `MIN_SECRET_LENGTH`), una sola fuente de verdad.
- TypeScript estricto: sin `any`, sin aserciones `!`, `const` en lugar de `let`. Usa `as` solo en los bordes (JSON, cookies, configuración).
- Sin código muerto: `npm run knip` debe quedar limpio y no se dejan claves de configuración sin uso.

### SOLID y patrones de NestJS

- Una responsabilidad por clase; los servicios grandes se dividen (ver `academic-periods/services/`).
- Depende de abstracciones: clases abstractas como token (DAO y puertos), enlazadas en el módulo con `{ provide, useClass }`.
- Puertos pequeños, de un método cuando se pueda.
- Validación global con `StandardSchemaValidationPipe`; autorización global, denegada por defecto; bitácora con `@Auditable` y el interceptor global.

### Errores

- Lanza la excepción HTTP de NestJS adecuada (400, 403, 404, 409) con un mensaje en inglés que diga qué pasó.
- Fuera del alcance del usuario responde 404, no 403, para no revelar que el registro existe.
- Ningún `catch` vacío. Si se traga un error, debe registrarlo con `Logger` y explicar el porqué en un comentario.

### Comentarios

- JSDoc en inglés para funciones y clases públicas.
- Los comentarios explican el porqué, no repiten lo que dice el código.

## 7. Seguridad

- El rol se lee siempre de la base de datos, nunca del token ni de la petición. El JWT solo lleva el id de sesión.
- Toda ruta privada exige JWT válido y sesión activa; no hay registro público.
- CSRF de doble envío (`src/config/csrf.ts`), Helmet, CORS sin comodín y secretos solo por variables de entorno.
- Nunca subas secretos; gitleaks corre en CI.

## 8. Fechas

- Zona del programa: Colombia (`America/Bogota`, -05:00, sin horario de verano).
- Una fecha sin hora (`"2026-12-11"`) es el comienzo del día en Colombia (`dateInputSchema`); para plazos y fechas de fin, el final del día (`endOfDayInputSchema`).

## 9. Pruebas

- **Unitarias** (`*.spec.ts` junto al código): servicios, reglas puras, esquemas, mappers y políticas, con DAO en memoria y puertos de prueba.
- **E2E** (`test/*.e2e-spec.ts`): flujos HTTP con `TestApi`, login y JWT reales.
- **Integración** (`test/*.integration-spec.ts`): Testcontainers con PostgreSQL y la imagen Docker.
- Cada regla de negocio nueva o corregida lleva su prueba.

## 10. Antes de hacer commit

Desde `app/`, donde viven `package.json` y todo el código.

Todo esto debe pasar:

```sh
npm run typecheck
npm run check:structure
npm run format:check
npm run lint
npm run lint:eslint
npm run spellcheck
npm run knip
npm test
npm run test:e2e
npm run build
```

Además:

- Con Docker disponible, `npm run test:integration`.
- Si cambian rutas o esquemas, regenera `docs/openapi.json` (`npm run build && npm run openapi:generate`) y pasa `npm run openapi:lint`.

## 11. Git

- Ramas: `feature/<hu>-<descripcion>`, `fix/…`, `refactor/…`, `ci/…`. Los PR van a `develop`; `main` es la rama de producción (SonarQube Community solo analiza `develop`).
- Commits en inglés con Conventional Commits y scope en kebab-case, o con el prefijo `[US-123]`: `refactor(api): …`, `fix(periods): …`. Las líneas del cuerpo, de máximo 100 caracteres.
- Sin atribución a IA: ni `Co-Authored-By` de Claude u otro asistente, ni pies "Generated with…" en commits o PR. Los commits van a nombre de quien los hace.
- No reescribas historia compartida (`develop`, `main`, ramas de otros) sin acordarlo con el equipo.

## 12. Documentación

- Cada rama anota sus cambios en `docs/changelog/unreleased/<rama>.md` (la `/` cambiada por `-`); ver `docs/changelog/README.md`.
- Una sola fuente de verdad por historia: requisitos y reglas en `specs/features/<funcionalidad>/spec.md`, componentes en `plan.md` y pendientes en `tasks.md`. No se crean documentos `docs/hu-XX`.
- `docs/` se ordena por tipo: `diseno-funcional/`, `adr/`, `audits/` (con su índice), `guides/` y `changelog/`.
- Todo documento para agentes de IA vive en `ai/` (ver `ai/README.md`). En la raíz solo queda `AGENTS.md`, un puntero que las herramientas buscan ahí.
- Si cambias una regla o decisión, actualiza el spec correspondiente en `specs/` y, si contradice a fleet-core-api, añade una fila en `specs/decisions/spec-discrepancies.md`.
