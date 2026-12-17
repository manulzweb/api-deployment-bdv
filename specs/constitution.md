# Constitución de Beca de tu Vida

## 1. Propósito

Beca de tu Vida es la API REST de la plataforma de seguimiento del programa de becas de la Secretaría de Educación. Gestiona instituciones de educación superior (IES), periodos académicos, beneficiarios, su seguimiento académico y la bitácora de cambios.

La fuente funcional es `docs/diseno-funcional/diseno-funcional-v1.0.md`. Estos specs la traducen a reglas técnicas verificables.

## 2. Stack tecnológico

- NestJS 12 (ESM) y TypeScript estricto.
- PostgreSQL con Prisma 7 (`@prisma/adapter-pg`).
- better-auth (correo y contraseña, sesiones, JWT EdDSA).
- `@nestjs/authentication` y `@nestjs/authorization` (denegado por defecto).
- Zod 4 para toda validación, con `StandardSchemaValidationPipe` global.
- Swagger / OpenAPI generado desde los esquemas Zod.
- Vitest, Supertest y Testcontainers.
- Oxlint, ESLint, Prettier, cspell, knip, nestjs-doctor y Spectral.

## 3. Arquitectura

La aplicación usa una arquitectura por capas organizada en módulos de NestJS bajo `src/modules/`.

Cada módulo de negocio contiene los componentes que necesita:

- Controller
- Service
- DAO (clase abstracta más implementación), como en fleet-core-api
- Schemas (Zod)
- DTO (tipos inferidos de los esquemas)
- Mapper (entidad → DTO de respuesta)

No todos los módulos necesitan todos los componentes.

## 4. Responsabilidades

- Los controladores atienden HTTP y declaran permisos y documentación.
- Los servicios implementan las reglas de negocio y coordinan operaciones.
- Los DAO encapsulan el acceso a datos.
- Los esquemas Zod validan la entrada y describen las respuestas.
- Los DTO son solo tipos `z.infer` de los esquemas.
- Los mappers convierten entidades en DTO de respuesta y evitan que campos internos lleguen a la API.

## 5. Seguridad

- Las contraseñas las cifra better-auth; nunca se guardan ni se devuelven en claro.
- Toda ruta privada exige un JWT válido y una sesión activa en la base de datos.
- Roles: `ADMIN`, `SUPERVISOR`, `IES_OPERATOR` y `STUDENT`.
- La autorización usa permisos (`@RequirePermission`) y alcance (`ScopeService`).
- El rol se lee siempre de la base de datos, nunca del token ni de la petición.
- No hay registro público: nadie puede asignarse un rol.
- Los secretos llegan por variables de entorno.

## 6. Integridad de datos

- El NIT de una IES y el código de un periodo son únicos.
- La bitácora es de solo inserción (un trigger rechaza `UPDATE`, `DELETE` y `TRUNCATE`).
- Un periodo cerrado no se modifica sin reapertura autorizada y motivo.
- Todo cambio sensible queda en la bitácora.
- Los cambios de esquema se versionan con migraciones de Prisma.

## 7. Estándares de desarrollo

- Código, rutas, campos de la API, mensajes y comentarios en inglés.
- Documentación del proyecto (`docs/`, `specs/`, changelog) en español.
- Los controladores no contienen reglas de negocio.
- Los servicios no dependen de objetos de Express.
- Solo Zod valida: no se usan `class-validator` ni `class-transformer`.
- Las reglas de negocio tienen pruebas automáticas.
- `scripts/check-structure.sh` verifica la estructura en CI.

## 8. Verificación

Cada funcionalidad tiene requisitos, criterios de aceptación, tareas y pruebas automáticas en `specs/features/<funcionalidad>/`.

Una funcionalidad está completa solo cuando su implementación cumple su especificación.
