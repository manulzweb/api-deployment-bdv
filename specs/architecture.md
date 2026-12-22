# Arquitectura de Beca de tu Vida

## 1. Estilo

El código vive en `app/`; las rutas de este documento (`src/…`, `test/…`) son relativas a esa carpeta.

Arquitectura por capas con módulos de NestJS. Cada módulo encapsula un dominio de negocio.

## 2. Estructura del proyecto

```
src/
├── main.ts, app.module.ts, app.setup.ts
├── common/        piezas compartidas, agrupadas por tipo (ver sección 3)
├── config/        configuración: variables, Swagger y límite de peticiones
├── database/      PrismaModule: pool compartida, cliente de public, clientes por IES y sus transacciones
├── generated/     clientes de Prisma de public y de una IES (generados, fuera de git)
├── images/        recursos estáticos (logo del correo)
└── modules/
    ├── auth/               autenticación y autorización
    ├── password-recovery/  recuperación de contraseña
    ├── health/             GET /health público, sin consultar la base
    ├── notifications/      correos que reaccionan a eventos del dominio
    ├── audit/              bitácora de auditoría
    ├── mail/               envío de correo (infraestructura)
    ├── ies/                instituciones de educación superior
    ├── programs/           programas académicos de cada IES
    ├── academic-periods/   periodos académicos y plazos por IES
    ├── grading-models/     modelos de calificación, versiones y su vigencia por IES
    ├── academic-tracking/  fichas de seguimiento, cortes, cálculo de notas y consolidado
    └── beneficiaries/      beneficiarios
prisma/      esquema y migraciones
scripts/     check-structure.sh y migraciones de los esquemas de IES
specs/       esta especificación
test/        pruebas e2e e integración
```

## 3. Carpeta `common/`

Hermana de `modules/`. Agrupa por tipo todo lo que usan varios módulos; cada módulo toma de aquí la base y solo añade lo propio.

```
common/
├── common.module.ts   enlaza los puertos con sus adaptadores actuales
├── decorators/        @Auditable, @RequirePermission, @CurrentUser, @Public y el tipo AuthUser (index.ts)
├── dto/               tipos compartidos: PaginationQueryDto, Page<T>
├── entities/          BaseEntity (id, createdAt, updatedAt)
├── enums/             Role, Permission, PERMISSIONS_BY_ROLE y estados de IES, periodo y beneficiario (index.ts)
├── guards/            AccessPolicy, que ejecuta el guard global de @nestjs/authorization
├── interceptors/      AuditInterceptor (global)
├── ports/             clases abstractas TransactionRunner, TenantTransactionRunner, AuditLogger, AuditLogWriter, EventPublisher y sus adaptadores provisionales
├── schemas/           esquemas Zod de texto, fecha y paginación
└── utils/             funciones puras: toPage, lectura de la petición auditada, saneamiento, InMemoryStore, describeError
```

Reglas:

- `common/` no importa nada de `modules/`. Cuando necesita algo de un módulo, declara un puerto (por ejemplo, `AuditLogWriter`, que `AuditModule` enlaza con `AuditService`).
- Los módulos no tienen carpetas `decorators/`, `enums/`, `guards/`, `interceptors/` ni `filters/`: esas piezas van en `common/`.
- No hay `filters/`: se usa el manejo de excepciones de NestJS, sin filtro propio.

## 4. Estructura de un módulo

Ejemplo:

```
ies/
├── ies.controller.ts
├── ies.module.ts
├── ies.service.ts
├── ies.types.ts
├── dto/            tipos z.infer (entrada y respuesta)
├── mapper/         ies.mapper.ts: entidad → IesResponseDto
├── dao/            ies.dao.ts (abstracta) y prisma-ies.dao.ts
└── schemas/        esquemas Zod de entrada y respuesta
```

Un módulo grande puede agrupar servicios en `services/` y reglas puras en `rules/` (ver `academic-periods`).

## 5. Responsabilidades

### Controller

- Define las rutas REST y su documentación Swagger.
- Recibe parámetros y cuerpos validados por los esquemas Zod.
- Declara el permiso con `@RequirePermission`, `@Can.Anyone()` o `@Public()`.
- Invoca servicios y devuelve la respuesta.

### Service

- Implementa las reglas de negocio.
- Comprueba el alcance del usuario con `ScopeService`.
- Coordina transacciones con `TransactionRunner` (`public`) o `TenantTransactionRunner` (el esquema de una IES, ADR-004).
- Registra auditoría con `AuditLogger` y publica eventos con `EventPublisher`.
- Lanza las excepciones HTTP de NestJS adecuadas.

### DAO

- Clase abstracta usada como token de inyección.
- Implementación con Prisma. Las versiones en memoria viven en `test/support`.
- Los DAO de datos de una IES toman su cliente de `TenantPrismaService` (ADR-004).
- Sin reglas de negocio.

### Mapper

- Convierte la entidad en el DTO de respuesta (fechas en ISO 8601, solo los campos públicos).
- Funciones puras en un objeto (`IesMapper.toResponse`), sin NestJS ni acceso a datos.
- Lo usa el controlador al responder. Los servicios devuelven entidades porque se las pasan entre sí (por ejemplo, los servicios de periodos usan `AcademicPeriodsService.findOne`).

### Schemas y DTO

- Los esquemas Zod validan y normalizan la entrada (`strictObject` rechaza campos desconocidos).
- Los mismos esquemas generan el OpenAPI.
- Los DTO son solo `z.infer<typeof schema>`.

## 6. Dirección de dependencias

- Controllers → services y mappers.
- Mappers → entidades y DTO de respuesta.
- Services → DAO abstractos y puertos de `common/`.
- DAO → Prisma o almacenamiento en memoria.
- Los esquemas no dependen de NestJS ni de servicios.
- Los módulos dependen de `common/`; `common/` nunca depende de un módulo.
- Los módulos usan `auth` solo a través de `src/modules/auth/index.ts`.

## 7. Componentes transversales

- `AuditInterceptor` global (`common/interceptors`): registra en la bitácora las rutas marcadas con `@Auditable`, a través del puerto `AuditLogWriter`.
- `ThrottlerGuard` global: límite de peticiones.
- Autenticación y autorización con los guards globales de `@nestjs/authentication` y `@nestjs/authorization`.

## 8. Errores

- Se usan las excepciones HTTP de NestJS.
- Duplicados y transiciones de estado no válidas responden `409`.
- Un registro fuera del alcance del usuario responde `404`, para no revelar que existe.
- Los errores inesperados no exponen detalles de la base de datos.
