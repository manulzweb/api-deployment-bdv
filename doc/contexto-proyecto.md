# Contexto del Proyecto — bdv-backend ("Beca de tu Vida")

> Documento de contexto actualizado tras el merge de la HU-23 en la rama de la HU-24.
> Sirve como resumen vivo del estado del proyecto: qué hay, cómo está organizado y qué falta.

## 1. Descripción general

Backend de la plataforma institucional **"Beca de tu Vida"**, construido con **NestJS + TypeScript (ESM)**.
La base de datos es **PostgreSQL** y el acceso a datos se hace con **Prisma ORM 7** (cliente generado en
`src/generated/prisma`, con driver adapter `@prisma/adapter-pg`; la URL de conexión no vive en el
schema sino en `prisma7.config.ts` para CLI/migraciones y en `PrismaService` para runtime).

La autenticación la provee **Better Auth**, integrada de dos maneras que confluyeron en un merge:

- **HU-24 (recuperación de contraseña):** instancia oficial de Better Auth con adaptador Prisma
  (`src/auth/auth.config.ts`), montada vía `@thallesp/nestjs-better-auth`, con envío de correo por
  `MailerService` y registro de auditoría en `bitacora`.
- **HU-23 (autenticación y autorización):** módulo propio (`src/auth/`) que crea su instancia de
  Better Auth (`crearBetterAuth` en `src/auth/config/better-auth.config.ts`, con `pg.Pool`),
  la monta manualmente en `main.ts` vía `montarBetterAuth()` (`toNodeHandler`), emite JWT
  (plugin `jwt`, EdDSA, expiración 10 min) y aplica autorización por capas
  (`@nestjs/authentication` + `@nestjs/authorization`, `@Requiere()`, `AlcanceService`).

**Tras el merge quedó un solo montaje activo: el de la HU-23.** Ver "Pendientes" (§9).

## 2. Ramas e historias de usuario

| Rama                                 | Historia | Contenido                                                                       |
| ------------------------------------ | -------- | ------------------------------------------------------------------------------- |
| `feat/hu-24-recuperacion-contraseña` | HU-24    | Recuperación/restablecimiento de contraseña con Better Auth + NestJS + Prisma 7 |
| `feat/hu-23-autenticacion`           | HU-23    | Módulo de autenticación/autorización (login, JWT, roles, políticas)             |
| `main` (base)                        | —        | Estructura inicial del proyecto                                                 |

Historial relevante en la rama actual:

- `3131ba1` `[US-24] chore: update config and dependencies`
- `7f12ce0` `[US-24] feat: integrate Better Auth password reset`
- `6369da1` `[US-23] feat: autenticación con better-auth, rutas de sesión y esquema Prisma`
- `53056f6` `[US-24] feat: merge HU-23 authentication module`

## 3. Stack y dependencias clave

- **Runtime/framework:** Node 22, NestJS 12, Express 5 (vía `@nestjs/platform-express`).
- **Auth:** `better-auth` 1.7, `@better-auth/prisma-adapter`, `@thallesp/nestjs-better-auth` 2.8,
  `@nestjs/authentication`, `@nestjs/authorization`, `zod`.
- **Datos:** `prisma`/`@prisma/client` 7.10, `@prisma/adapter-pg`, `pg`.
- **Correo:** `@nestjs-modules/mailer` + `nodemailer` (SMTP por variables de entorno).
- **Otros:** `@nestjs/throttler` (rate limiting global), `@nestjs/swagger`, `class-validator`/`class-transformer`.
- **Tooling:** Vitest, oxlint (con reglas type-aware), Husky (hooks `pre-commit` y `commit-msg`),
  Prettier.

## 4. Estructura del proyecto

```text
bdv-backend/
├── docker-compose.yml          # servicios: api (NestJS) + db (PostgreSQL 16)
├── Dockerfile                  # node:22-alpine, npm ci, CMD npm run start:dev
├── prisma7.config.ts           # config de Prisma CLI (schema, migraciones, DATABASE_URL)
├── prisma/
│   ├── schema.prisma           # modelos de dominio + modelos de Better Auth
│   ├── migrations/             # migraciones (incl. better_auth_password_reset y auth de HU-23)
│   └── sql/bitacora_append_only.sql
├── doc/                        # este documento
└── src/
    ├── main.ts                 # bootstrap: bodyParser:false, montarBetterAuth(), Swagger
    ├── app.module.ts           # ConfigModule + Throttler + Prisma/Mail/Audit + AuthModule (HU-23)
    ├── auth/                   # HU-23: módulo de autenticación/autorización
    │   ├── config/             # leerAuthConfig() y crearBetterAuth()
    │   ├── controllers/        # /auth/login, /auth/token, /auth/me, /auth/logout
    │   ├── providers/          # JwtFirmaProvider (capas 1-2)
    │   ├── services/           # UsuarioAutenticadoService, AlcanceService (capas 3-6)
    │   ├── policies/           # AccesoPolicy (@Requiere)
    │   ├── repositories/       # SesionRepository, UsuarioRepository
    │   ├── setup/              # montar-better-auth.ts (toNodeHandler + CORS + body parsers)
    │   ├── schemas/ decorators/ constants/ interfaces/
    │   ├── auth.config.ts      # ← instancia HU-24 (thallesp) — queda huérfana tras el merge
    │   └── auth.bridge.service.ts  # ← puente HU-24 mail/auditoría — ídem
    ├── common/
    │   ├── configuration/      # configuration.ts (port + datos de Postgres desde env)
    │   └── swagger/            # swagger-config.ts (setup de Swagger de la HU-23)
    ├── mail/                   # MailModule (global) + MailService.enviarRecuperacionPassword()
    ├── prisma/                 # PrismaService (adapter-pg + extensión soft-delete) y PrismaModule
    ├── modules/audit/          # AuditModule (global, append-only): service, interceptor, controller, DTOs
    └── generated/prisma/       # cliente generado (ignorado por git; regenerar con `npx prisma generate`)
```

## 5. Modelo de datos (Prisma)

- **Dominio propio:** `Usuario` (tabla `usuarios`, con `RolUsuario` ADMIN/SUPERVISOR/OPERADOR_IES/CONSULTA
  y borrado lógico), `Bitacora` (tabla `bitacora`, **append-only**: solo insert/lectura; enum
  `AccionAuditoria`). Este es el modelo legado/manual previo a Better Auth.
- **Better Auth:** `User` (`user`), `Session` (`session`), `Account` (`account`), `Verification`
  (`verification`) y `Jwks` (llaves del plugin JWT, HU-23). El `User` de la HU-23 incluye campos
  adicionales protegidos (`role`, `iesId`, `estudianteId`, con `input: false`).

> ⚠️ **El schema fusionado tiene duplicados** (`model User` definido dos veces y campo `token`
> repetido en `Session`): `prisma validate`/`generate` fallan con el archivo actual. Ver §9.

## 6. Autenticación y autorización

### HU-23 (montaje vigente)

- Instancia Better Auth creada por `crearBetterAuth()` (pool `pg`), `basePath: /api/auth`,
  `emailAndPassword.enabled` con `disableSignUp: true`, plugin `jwt` (EdDSA, token 10 min cuyo
  payload solo lleva `sub` y `sid` — el rol nunca viaja en el JWT, se lee de la BD), sesión sin
  caché de cookie.
- Capas de seguridad por petición: 1-2) firma y vigencia del JWT → 401; 3-4) sesión/usuario en BD
  → 401; 5) `@Requiere()` según rol → 403; 6) `AlcanceService` (pertenencia a IES/propio) → 404.
- Montaje manual en `main.ts`: `NestFactory.create(AppModule, { bodyParser: false })` +
  `montarBetterAuth(app)` (CORS al frontend configurado, handler en `/api/auth/*splat` y reposición
  de parsers JSON/urlencoded para el resto de la API).

### HU-24 (recuperación de contraseña, implementada sobre montaje thallesp)

- `src/auth/auth.config.ts`: `prismaAdapter(prisma, { provider: 'postgresql' })`,
  `trustedOrigins: [FRONTEND_URL]`, plugin `openAPI()`, y en `emailAndPassword`:
  `resetPasswordTokenExpiresIn: 900`, `sendResetPassword` (correo vía `MailerService`) y
  `onPasswordReset` (registro en `bitacora` vía `AuditService`, sin datos sensibles).
- Endpoints: `POST /api/auth/request-password-reset`, `POST /api/auth/reset-password`
  y `GET /api/auth/reset-password/{token}` (este último exige query `callbackURL`).
- Verificaciones realizadas: token aleatorio de un solo uso y 15 min de vigencia, respuesta genérica
  anti-enumeración (200 aunque el correo no exista), rechazo de clave vieja tras el cambio, y
  validaciones de formato/longitud (mínimo 8 caracteres, sin complejidad exigida).

> ⚠️ Tras el merge, la instancia de la HU-24 quedó **sin uso** y su `crearBetterAuth()` de la HU-23
> **no tiene** `sendResetPassword`/`onPasswordReset`: hay que portar esos callbacks (ver §9).

## 7. Módulos transversales

- **PrismaModule / PrismaService:** global; cliente con extensión de _soft delete_ para modelos de
  negocio (`Estudiante`, `FichaSeguimiento`, `PlanCondonacion`, `Evidencia`, `ModeloCalificacion`,
  `IES`, `Programa` — se activan al definirse) y cliente base sin extensión para auditoría histórica.
- **MailModule / MailService:** global; `MailerModule.forRootAsync` con SMTP desde env
  (`SMTP_HOST/PORT/USER/PASS/FROM`) y plantilla institucional de recuperación (texto + HTML escapado).
- **AuditModule:** global; único punto de escritura `AuditService.registrar()` (sin update/delete),
  `AuditInterceptor` global, endpoints de lectura `GET /audit` y `GET /audit/estudiante/:id`
  (fallan cerrado con 401 si no hay usuario con rol; mapeo con la HU-23 pendiente).

## 8. Variables de entorno, Docker y comandos

Variables (nombres; ver `.env.example` para la plantilla — **nunca** subir el `.env` real):

```text
NODE_ENV, PORT, APP_PORT, FRONTEND_URL, DATABASE_URL,
POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB, POSTGRES_PORT, POSTGRES_HOST,
SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM,
BETTER_AUTH_SECRET, BETTER_AUTH_URL
```

Comandos habituales:

```bash
docker compose up -d --build        # api (:3002) + db (PostgreSQL)
npm run start:dev                   # desarrollo con watch (fuera de Docker)
npm run build && npm test && npm run lint
npx prisma generate                 # regenerar cliente (src/generated/prisma)
npx prisma migrate dev              # migraciones en desarrollo (Postgres en :5435 por defecto)
```

Notas de Docker:

- El servicio `api` monta el código como volumen y usa un volumen anónimo para `node_modules`:
  si se instalan dependencias nuevas, hay que recrear ese volumen o el contenedor verá módulos viejos.
- `docker-compose.yml` fija heap de Node y memoria del `api` (variables `NODE_HEAP_MB`, `APP_MEM_LIMIT`)
  porque `nest start --watch` se quedaba sin memoria compilando.
- `dist/` y `src/generated/` pueden quedar propiedad de root por el contenedor; ante un
  `EACCES` en el build local: `docker run --rm -v "$PWD:/app" alpine chmod -R a+rwX /app/dist`.

Convenciones de git:

- Mensajes obligatorios validados por Husky (`commit-msg`): `[US-XXX] tipo: descripción`
  (tipos: `feat`, `fix`, `test`, `refactor`, `docs`, `chore`). **Sin** ámbito entre paréntesis.
- El `pre-commit` corre lint + tests + build; los warnings de lint no bloquean (0 errores = ok).

## 9. Pendientes y riesgos conocidos

1. **`prisma/schema.prisma` roto tras el merge:** `model User` duplicado (HU-24 sin campos extra +
   HU-23 con `role/iesId/estudianteId`) y campo `token` repetido en `Session`. Hay que dejar una sola
   definición `User` (con los campos de la HU-23) y regenerar cliente + migración.
2. **Callbacks de la HU-24 no portados a la HU-23:** `crearBetterAuth()` no define
   `sendResetPassword` ni `onPasswordReset` ni `resetPasswordTokenExpiresIn`. Sin portarlos, el
   restablecimiento no envía nuestro correo institucional ni audita en `bitacora`. El puente
   `AuthBridgeService` (mail/auditoría vía DI) debe adaptarse al nuevo montaje o los callbacks deben
   resolver los servicios desde el contenedor.
3. **Doble instancia Better Auth en el árbol:** `src/auth/auth.config.ts` (thallesp/Prisma) quedó
   huérfana frente al montaje vigente; decidir si se elimina o se reutiliza como configuración única.
4. **Swagger:** la fusión de rutas de restablecimiento (HU-24) se perdió al prevalecer el `main.ts`
   de la HU-23; verificar qué documenta `swaggerConfig()` y re-fusionar solo los endpoints de
   restablecimiento si se requiere.
5. **`.env.example` incompleto:** faltan `BETTER_AUTH_SECRET` y `BETTER_AUTH_URL`.
6. **Carpeta `mock/modulo-auth-bdv (3)/`** proveniente de la rama HU-23: valorar retirarla del repo.
7. **Mapeo de roles:** `AuditController`/`AuditInterceptor` esperan `request.user.rol` con valores de
   `RolUsuario`; la HU-23 expone roles propios (`ADMIN`, `OPERADOR`, `ESTUDIANTE`, …). Unificar.
8. **Política de contraseñas:** solo 8+ caracteres, sin complejidad; si se requiere, configurarla.
9. **Frontend:** la página `/reset-password` (consume `?token=`) vive en otro repo y debe existir
   para cerrar el flujo de cara al usuario.
10. **Modelo `Usuario` legado** (con `passwordHash`): convive con `User` de Better Auth; definir si se
    migra o se depreca.

## 10. Estado verificado (resumen)

- Flujo HU-24 probado de punta a punta antes del merge (registro, correo SMTP real, token 15 min de
  un solo uso, login con clave nueva, auditoría en `bitacora`, validaciones y casos borde).
- Tras el merge: `npm test` en verde (32 tests, incluidas las suites de la HU-23 y de auditoría),
  lint sin errores y build correcto (con el `schema.prisma` aún pendiente de unir, ver §9.1).
- Documentación de endpoints de restablecimiento disponible en Swagger según montaje vigente (ver §9.4).
