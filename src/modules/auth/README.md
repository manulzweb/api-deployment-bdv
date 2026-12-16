# Módulo de autenticación (`src/modules/auth`)

## La idea en una frase

**Primero se verifica la firma; el rol se lee de la base de datos, nunca de lo que envía el cliente.**

## Estructura por capas

```
src/modules/auth/
├── auth.module.ts            ← une todo (empieza a leer aquí)
├── index.ts                  ← lo que pueden importar los demás módulos
│
├── config/                   CONFIGURACIÓN
│   ├── auth.config.ts            lee y valida el .env
│   └── better-auth.config.ts     login, sesiones y JWT
│
├── constants/                CONSTANTES
│   └── auth.tokens.ts            nombres para inyección de dependencias
│
├── interfaces/               TIPOS
│   └── records.interface.ts      filas de la BD (sesión, usuario)
│
├── dao/                      CAPA DE DATOS (solo habla con la BD)
│   ├── session.dao.ts
│   └── user.dao.ts
│
├── providers/                SEGURIDAD capas 1-2: verifica la FIRMA
│   └── jwt-signature.provider.ts header Authorization: Bearer <jwt>
│
├── services/                 LÓGICA
│   ├── authenticated-user.service.ts   SEGURIDAD capas 3-4: sesión y usuario en BD
│   └── scope.service.ts                SEGURIDAD capa 6: IES / estudiante
│
└── setup/
    └── mount-better-auth.ts      conecta /api/auth/* en main.ts
```

Las piezas compartidas con los demás módulos viven en `src/common`:

- `common/enums/index.ts`: roles, permisos y matriz rol → permisos.
- `common/decorators/`: `@RequirePermission(Permission.X)`, `@CurrentUser()`, `@Public()` y el tipo `AuthUser` con su `AccessScope`.
- `common/guards/access.policy.ts`: SEGURIDAD capas 5-6, reglas (true / false) que ejecuta el guard global de `@nestjs/authorization`.

## El recorrido de una petición

```
Petición
  │
  ├─ Capa 1  ¿La firma del JWT es válida?          providers/        → 401
  ├─ Capa 2  ¿El token no venció y es nuestro?     providers/        → 401
  ├─ Capa 3  ¿La sesión sigue abierta en la BD?    authenticated-user.service → 401
  ├─ Capa 4  ¿El usuario existe con rol válido?    authenticated-user.service → 401
  │          (aquí se lee el ROL de la BD)
  ├─ Capa 5  ¿Su rol tiene el permiso?             @RequirePermission() → 403
  └─ Capa 6  ¿El registro es de su IES o es suyo?  ScopeService      → 404
  │
  ▼
Controlador
```

## Cómo proteger una ruta (lo que usarás todos los días)

```ts
import {
  CurrentUser,
  RequirePermission,
  type AuthUser,
} from '../../common/decorators/index.js';
import { Permission } from '../../common/enums/index.js';
import { ScopeService } from '../auth/index.js';

@Controller('students')
export class StudentsController {
  constructor(
    private readonly students: StudentDao,
    private readonly scope: ScopeService,
  ) {}

  // Listado: filtra en la consulta según el alcance del usuario.
  @Get()
  @RequirePermission(Permission.REPORTS_VIEW)
  list(@CurrentUser() user: AuthUser) {
    return this.students.list(this.scope.filterFor(user));
  }

  // Un registro: búscalo en la BD y luego verifica el alcance.
  @Get(':id')
  @RequirePermission(Permission.STUDENTS_MANAGE)
  async findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    const student = await this.students.findById(id);
    if (!student) throw new NotFoundException();
    await this.scope.assertStudentAccess(user, student); // 404 si no es de su IES
    return student;
  }
}
```

### Reglas de oro

1. **Toda ruta** lleva `@RequirePermission(...)`, `@Can.Anyone()` o `@Public()`. Si no lleva ninguno, responde 403.
2. **Nunca** uses un `iesId`, `role` o `studentId` que venga del body, la query o un header para decidir permisos. Usa `@CurrentUser()` o el registro leído de la BD.
3. Para **un registro** usa `scope.assert...Access()`. Para **listados** usa `scope.filterFor()`.
4. El rol de un usuario solo se cambia en la base de datos, nunca desde la API pública.

## Puesta en marcha

1. Agrega al `.env`:
   ```
   BETTER_AUTH_URL=http://localhost:3000
   BETTER_AUTH_SECRET=        # genera uno con: openssl rand -base64 48
   TRUSTED_ORIGINS=http://localhost:5173
   DATABASE_URL=postgres://nodejs:123456@localhost:5434/postgres
   ```
2. El módulo **no incluye migraciones**. Deben existir:
   - las tablas de better-auth: `user`, `session`, `account`, `verification` y `jwks`;
   - en `user`, las columnas `role`, `iesId` y `studentId`.
3. No hay registro público. Los usuarios (con `role`, y `iesId` o `studentId`) se crean por fuera de este módulo, por ejemplo con un seed o con el futuro módulo de gestión de usuarios.

## Frontend

Todas las rutas que usa el frontend están bajo `/api/v1`. Las de better-auth (`/api/auth/*`) son internas: no se llaman desde el frontend.

1. Login: `POST /api/v1/auth/login` con `credentials: 'include'`.
2. Token: `POST /api/v1/auth/refresh` (con la cookie del paso 1) devuelve un JWT de 10 minutos.
3. CSRF: antes de cada `POST`, `PATCH` o `DELETE` fuera de `/api/v1/auth`, `GET /api/v1/csrf-token` y enviar su valor en la cabecera `X-CSRF-Token`.
4. Cada llamada a la API: header `Authorization: Bearer <token>`. Cuando vence, se pide otro (paso 2).

## Pruebas

`npm test` corre:

- `src/common/guards/access.policy.spec.ts`: las reglas, una por una;
- `auth.integration.spec.ts`: login real, JWT falsificados, permisos, alcance y logout.
