# Auditoría previa a HU-21: administración de usuarios y permisos

Fecha: 14-12-2026 · Rama: `feature/administracion-y-permisos` · Fuente: diseño funcional v1.0 (secciones 3.1, 5.1, 11, 12, 13, F1, F3) y el código de `develop`.

> No encontré el texto de HU-21 en el repositorio: solo se la nombra en `ADR-001`, `ADR-002` y `CONTRIBUTING.md` (`feature/hu-21-gestion-usuarios`) como módulo transversal de permisos. Esta auditoría asume que cubre la gestión de usuarios (alta, rol, alcance, estado) y la matriz de permisos. Si el backlog dice otra cosa, hay que ajustar la sección 5.

## 1. Qué ya existe (no rehacer)

| Pieza                                                                    | Dónde                                             |
| ------------------------------------------------------------------------ | ------------------------------------------------- |
| Roles `ADMIN`, `SUPERVISOR`, `IES_OPERATOR`, `STUDENT` y matriz          | `src/common/enums/index.ts`                       |
| `@RequirePermission`, `@Can.Anyone()`, `@Public()`, denegado por defecto | `src/common/decorators/`, `AccessPolicy`          |
| Rol y alcance leídos de la BD en cada petición                           | `authenticated-user.service.ts`                   |
| `ScopeService` (404 fuera de alcance, `filterFor`)                       | `src/modules/auth/services/scope.service.ts`      |
| `/auth/login`, `refresh`, `logout`, `me`; sin registro público           | `auth.controller.ts`, `better-auth.config.ts`     |
| `role`, `iesId`, `studentId` con `input: false`                          | probado en `auth.integration.spec.ts`             |
| Bitácora `@Auditable` con saneo de `password`/`token`                    | `audit.interceptor.ts`, `sanitize-audit-value.ts` |
| Recuperación de contraseña (enlace de 15 min, un solo uso)               | `password-recovery/`                              |

Pendientes declarados en `specs/features/authentication/tasks.md`: AUTH-T016 (módulo de usuarios) y AUTH-T017 (seed de usuarios iniciales). HU-21 es AUTH-T016.

## 2. Conformidad de la matriz con la sección 11

La matriz de `PERMISSIONS_BY_ROLE` coincide con la tabla 11 y con 3.1 en todas las filas. Observaciones:

1. **Falta un permiso para gestionar usuarios.** No existe `users:manage` (ni `users:view`) en `Permission`. Es el primer cambio necesario y debe ir solo a `ADMIN`.
2. `ADMIN` tiene `PROMOTION_RUN`, pero la tabla 11 le da solo «aprueba excepciones». Es inocuo (el Admin tiene control total, 3.1) pero conviene dejarlo documentado como decisión.
3. «Admin: control total» (3.1) frente a «—» en crear planes y registrar fichas (11): el código sigue la tabla 11. Mantenerlo y anotarlo en `spec-discrepancies.md`.
4. El perfil «Consulta / Auditor» sigue fuera del MVP (discrepancia nº 6). Si HU-21 lo incluyera, habría que añadir un rol, su alcance y la migración.
5. La matriz es estática, en código. El principio «configuración sobre código» (sección 1) no se aplica a los permisos. Para el MVP es razonable; decidirlo explícitamente.

## 3. Brechas que bloquean HU-21

| #   | Brecha                                                                                                                                                                                                | Evidencia                                                 | Gravedad |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | -------- |
| B1  | No hay módulo de usuarios: ninguna ruta crea, lista, edita ni desactiva usuarios. Solo el seed los crea.                                                                                              | `src/modules/` no tiene `users/`                          | Alta     |
| B2  | La tabla `user` no tiene estado (activo/inactivo). No se puede suspender a un operador ni cubrir «cambio de operador de la IES» (sección 13) sin borrarlo.                                            | `prisma/schema.prisma:54-76`                              | Alta     |
| B3  | `user.role` es `String` sin restricción en la BD y `iesId`/`studentId` no son claves foráneas. Un `IES_OPERATOR` sin IES se detecta recién al iniciar sesión (401).                                   | `schema.prisma:59-63`, `scopeFor()`                       | Alta     |
| B4  | F1.2 dice que un operador se vincula a «una o varias» IES; el modelo (`iesId` único) y `AccessScope` (`iesId` único) solo admiten una.                                                                | `auth.controller` / `AccessScope`                         | Media    |
| B5  | `Ies.delegatesGradingModel` existe en Prisma y `AccessPolicy` lo usa, pero ningún esquema, DTO ni ruta de IES permite cambiarlo. La delegación de la sección 11 («si se delega») no se puede activar. | `schema.prisma:189`; sin resultados en `src/modules/ies/` | Media    |
| B6  | Desactivar un usuario o cambiarle el rol no revoca sus sesiones. El rol sí se relee, pero un usuario desactivado seguiría con sesión válida salvo que `AuthenticatedUserService` lo compruebe.        | `authenticated-user.service.ts`                           | Alta     |
| B7  | `AuditAction` no tiene acciones propias (cambio de rol, desactivación, reasignación de IES). `STATUS_CHANGE` y `UPDATE` no distinguen un cambio de rol, que es el evento más sensible.                | `schema.prisma:17-26`                                     | Media    |
| B8  | Alta de usuario: no hay flujo de credenciales. F3.3 dice «envía credenciales»; mandar una contraseña en claro es mala práctica.                                                                       | spec F3.3                                                 | Alta     |

## 4. Riesgos de seguridad a cubrir en el diseño

- **Escalada de privilegios:** el alta y el cambio de rol deben ser solo de `ADMIN`; `SUPERVISOR` no gestiona usuarios (3.1). Un operador nunca debe poder crear ni ver usuarios de otra IES.
- **Autodaño:** impedir que un Admin se quite su propio rol o se desactive, y que se desactive al último Admin activo.
- **Los campos protegidos hoy lo están porque `input: false` bloquea las rutas públicas de better-auth.** El módulo de usuarios los escribirá desde el servidor: debe validarlos con Zod (`z.strictObject`, `z.enum(Role)`) y comprobar la coherencia rol ↔ alcance (`IES_OPERATOR` exige `iesId` existente y activa; `STUDENT` exige `studentId`; `ADMIN`/`SUPERVISOR` no llevan alcance).
- **Contraseñas:** no se aceptan ni se devuelven. Opción recomendada: crear la cuenta sin contraseña utilizable y enviar un enlace de «definir contraseña» reutilizando HU-24. El TTL de 15 minutos es corto para una invitación; decidir si se usa uno propio (constante con nombre, no un valor mágico).
- **Enumeración de correos:** el alta con correo repetido responde `409`; es aceptable porque la ruta es solo de Admin, pero no debe filtrarse en rutas públicas.
- **Bitácora:** las rutas de usuarios deben llevar `@Auditable` con motivo obligatorio en cambio de rol, desactivación y reasignación. Verificar que `sanitize-audit-value` oculte `password` y `token` en el `oldValue` leído del modelo `User` (las columnas de `account` no se leen, pero confirmarlo con una prueba).
- **CSRF y límite de peticiones:** las rutas nuevas, bajo `/api/v1/users`, quedan protegidas por CSRF (solo se excluye `/api/auth/*`) y por el `ThrottlerGuard` global. Ningún cambio necesario.
- **Rutas de better-auth siguen expuestas** en `/api/auth/*` (por ejemplo `update-user`, `change-email`, `list-sessions`). Revisar cuáles quedan habilitadas; `change-email` sin verificación permitiría a un usuario cambiar su identidad. Hoy solo se prueba que `update-user` no cambie el rol.

## 5. Límites con otras historias (AGENTS.md §1)

- **HU-06 (beneficiarios):** F3.3 «crea usuario del estudiante» le pertenece. HU-21 debe exponer el puerto (clase abstracta en `common/ports/`, por ejemplo uno de un solo método para crear la cuenta de un estudiante) y no tocar `src/modules/beneficiaries/`. Hoy esas rutas responden `501`.
- **HU-01 (IES):** el interruptor `delegatesGradingModel` (B5) es un campo de IES. Cambiar el contrato de IES exige preguntar antes (§1). Alternativa: que lo cambie el módulo de usuarios/permisos con su propia ruta; decidirlo con quien lleva HU-01.
- **HU-22/24 (bitácora):** reutilizar `@Auditable`; si se añaden acciones al enum `AuditAction`, es una migración que toca la tabla de solo inserción (el trigger no impide cambiar el enum, pero avisar).
- **HU-03 (modelos):** solo consume `canConfigureGradingModel`; no se modifica.

## 6. Propuesta de alcance y diseño (para validar antes de codificar)

Estructura según §3 de AGENTS.md:

```text
src/modules/users/
├── users.controller.ts      GET/POST /users, GET/PATCH /users/:id, POST /users/:id/deactivate|activate
├── users.module.ts
├── users.service.ts         reglas: coherencia rol ↔ alcance, último Admin, autodaño, revocar sesiones
├── users.types.ts
├── dao/                     users.dao.ts (abstracta) + InMemoryUsersDao + PrismaUsersDao
├── dto/ mapper/ schemas/    Zod estricto; el mapper nunca incluye hash ni tokens
└── rules/                   assertCoherentScope, assertNotLastAdmin
```

Más: `Permission.USERS_MANAGE` solo para `ADMIN`; migración con `user.status` y restricciones (`CHECK` de rol; FK de `iesId`); `AuthenticatedUserService` rechaza usuarios inactivos (401) y las desactivaciones revocan las sesiones; `GET /roles` de solo lectura con la matriz, si el backlog lo pide.

Reglas de negocio a probar (AGENTS.md §9):

1. Solo `ADMIN` crea, edita y desactiva; `SUPERVISOR`, operador y estudiante reciben `403`.
2. `IES_OPERATOR` sin `iesId`, o con una IES inexistente o `INACTIVE`: `400`.
3. Correo repetido (sin distinguir mayúsculas): `409`.
4. Un Admin no puede desactivarse ni quitarse el rol; el último Admin activo no se puede desactivar: `409`.
5. Un usuario desactivado con JWT vigente: `401` en la siguiente petición.
6. El cambio de rol exige motivo y queda en bitácora con valor anterior y nuevo.
7. Ninguna respuesta ni registro de bitácora contiene contraseñas o tokens.
8. Un Admin no puede crear usuarios con un rol fuera de `Role` ni con campos desconocidos (`strictObject`).

Además: regenerar `docs/openapi.json`, anotar el cambio en `docs/changelog/14-12-2026-changelog.md`, actualizar `specs/features/authentication/` (o crear `specs/features/users/`) y marcar solo AUTH-T016. AUTH-T017 (seed) y la creación de cuentas de estudiantes no se marcan.

## 7. Decisiones que necesito de quien lleva el producto

1. ¿Un operador puede pertenecer a **varias IES** (F1.2) o a una (sección 12)? Recomendación: una, y documentarlo en `spec-discrepancies.md`.
2. ¿Cómo recibe el usuario su primera contraseña? Recomendación: enlace de definición, no contraseña en claro.
3. ¿Se necesita desactivar usuarios (sí, por B2) y reactivarlos? ¿Quién, solo `ADMIN`?
4. ¿HU-21 incluye el interruptor de delegación del modelo (B5) y el rol «Consulta»?
5. ¿Se añaden acciones propias a `AuditAction` o basta `STATUS_CHANGE` + `entity: 'User'` + motivo?

## 8. Orden de trabajo sugerido

1. Resolver las decisiones 1 a 5.
2. `Permission.USERS_MANAGE`, matriz y prueba de `AccessPolicy`.
3. Migración: estado del usuario, restricciones de rol y claves foráneas.
4. Esquemas, reglas puras y DAO (en memoria primero, luego Prisma).
5. Servicio, controlador, mapper, `@Auditable`.
6. Comprobación de usuario inactivo y revocación de sesiones en `AuthenticatedUserService`.
7. Pruebas unitarias, e2e y de integración; OpenAPI; changelog; specs.
8. Los diez comandos de la sección 10 de AGENTS.md.
