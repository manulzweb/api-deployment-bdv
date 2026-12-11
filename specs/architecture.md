# Arquitectura de Beca de tu Vida

## 1. Estilo

Arquitectura por capas con módulos de NestJS. Cada módulo encapsula un dominio de negocio.

## 2. Estructura del proyecto

```
src/
├── main.ts, app.module.ts, app.setup.ts
├── common/        decoradores, esquemas, puertos y utilidades compartidas
├── config/        lectura y validación de la configuración
├── database/      PrismaService y PrismaModule
├── generated/     cliente de Prisma (generado, fuera de git)
├── images/        recursos estáticos (logo del correo)
└── modules/
    ├── auth/               autenticación y autorización
    ├── password-recovery/  recuperación de contraseña
    ├── audit/              bitácora de auditoría
    ├── mail/               envío de correo (infraestructura)
    ├── ies/                instituciones de educación superior
    ├── academic-periods/   periodos académicos y plazos por IES
    └── beneficiaries/      beneficiarios
prisma/      esquema y migraciones
scripts/     check-structure.sh
specs/       esta especificación
test/        pruebas e2e e integración
```

## 3. Estructura de un módulo

Ejemplo:

```
ies/
├── ies.controller.ts
├── ies.module.ts
├── ies.service.ts
├── ies.types.ts
├── dto/            tipos z.infer
├── repositories/   ies.repository.ts (abstracta) e in-memory-ies.repository.ts
└── schemas/        esquemas Zod de entrada y respuesta
```

Un módulo grande puede agrupar servicios en `services/` y reglas puras en `rules/` (ver `academic-periods`).

## 4. Responsabilidades

### Controller

- Define las rutas REST y su documentación Swagger.
- Recibe parámetros y cuerpos validados por los esquemas Zod.
- Declara el permiso con `@RequirePermission`, `@Can.Anyone()` o `@Public()`.
- Invoca servicios y devuelve la respuesta.

### Service

- Implementa las reglas de negocio.
- Comprueba el alcance del usuario con `ScopeService`.
- Coordina transacciones con `TransactionRunner`.
- Registra auditoría con `AuditLogger` y publica eventos con `EventPublisher`.
- Lanza las excepciones HTTP de NestJS adecuadas.

### Repository

- Clase abstracta usada como token de inyección.
- Implementación en memoria mientras no exista la tabla; después, con Prisma.
- Sin reglas de negocio.

### Schemas y DTO

- Los esquemas Zod validan y normalizan la entrada (`strictObject` rechaza campos desconocidos).
- Los mismos esquemas generan el OpenAPI.
- Los DTO son solo `z.infer<typeof schema>`.

## 5. Dirección de dependencias

- Controllers → services.
- Services → repositorios abstractos y puertos de `common/`.
- Repositorios → Prisma o almacenamiento en memoria.
- Los esquemas no dependen de NestJS ni de servicios.
- Los módulos usan `auth` solo a través de `src/modules/auth/index.ts`.

## 6. Componentes transversales

- `common/`: `TransactionRunner`, `AuditLogger`, `EventPublisher`, esquemas de texto y fecha, Swagger.
- `AuditInterceptor` global: registra en la bitácora las rutas marcadas con `@Auditable`.
- `ThrottlerGuard` global: límite de peticiones.
- Autenticación y autorización con los guards globales de `@nestjs/authentication` y `@nestjs/authorization`.

## 7. Errores

- Se usan las excepciones HTTP de NestJS.
- Duplicados y transiciones de estado no válidas responden `409`.
- Un registro fuera del alcance del usuario responde `404`, para no revelar que existe.
- Los errores inesperados no exponen detalles de la base de datos.
