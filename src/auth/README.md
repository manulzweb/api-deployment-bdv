# Módulo de autenticación (`src/auth`)

## La idea en una frase

**Primero se verifica la firma; el rol se lee de la base de datos, nunca de lo que envía el cliente.**

## Estructura por capas

```
src/auth/
├── auth.module.ts            ← une todo (empieza a leer aquí)
├── index.ts                  ← lo que pueden importar los demás módulos
│
├── config/                   CONFIGURACIÓN
│   ├── auth.config.ts            lee y valida el .env
│   └── better-auth.config.ts     login, sesiones y JWT
│
├── constants/                CONSTANTES
│   ├── roles.constant.ts         roles del MVP, permisos y matriz rol → permisos
│   └── auth.tokens.ts            nombres para inyección de dependencias
│
├── interfaces/               TIPOS
│   ├── usuario.interface.ts      el Usuario autenticado y su Alcance
│   └── registros.interface.ts    filas de la BD (sesión, usuario)
│
├── repositories/             CAPA DE DATOS (solo habla con la BD)
│   ├── sesion.repository.ts
│   └── usuario.repository.ts
│
├── providers/                SEGURIDAD capas 1-2: verifica la FIRMA
│   └── jwt-firma.provider.ts     header Authorization: Bearer <jwt>
│
├── services/                 LÓGICA
│   ├── usuario-autenticado.service.ts  SEGURIDAD capas 3-4: sesión y usuario en BD
│   └── alcance.service.ts              SEGURIDAD capa 6: IES / estudiante
│
├── policies/                 SEGURIDAD capas 5-6: reglas (true / false)
│   └── acceso.policy.ts
│
├── decorators/
│   └── requiere.decorator.ts     @Requiere(Permiso.X)
│
└── setup/
    └── montar-better-auth.ts     conecta /api/auth/* en main.ts
```

## El recorrido de una petición

```
Petición
  │
  ├─ Capa 1  ¿La firma del JWT es válida?          providers/        → 401
  ├─ Capa 2  ¿El token no venció y es nuestro?     providers/        → 401
  ├─ Capa 3  ¿La sesión sigue abierta en la BD?    usuario-autenticado.service → 401
  ├─ Capa 4  ¿El usuario existe con rol válido?    usuario-autenticado.service → 401
  │          (aquí se lee el ROL de la BD)
  ├─ Capa 5  ¿Su rol tiene el permiso?             @Requiere()       → 403
  └─ Capa 6  ¿El registro es de su IES o es suyo?  AlcanceService    → 404
  │
  ▼
Controlador
```

## Cómo proteger una ruta (lo que usarás todos los días)

```ts
import { CurrentUser } from '@nestjs/authentication';
import {
  AlcanceService,
  Permiso,
  Requiere,
  type Usuario,
} from '../auth/index.js';

@Controller('estudiantes')
export class EstudiantesController {
  constructor(
    private readonly estudiantes: EstudiantesRepository,
    private readonly alcance: AlcanceService,
  ) {}

  // Listado: filtra en la consulta según el alcance del usuario.
  @Get()
  @Requiere(Permiso.REPORTES_VER)
  listar(@CurrentUser() usuario: Usuario) {
    return this.estudiantes.listar(this.alcance.filtro(usuario));
  }

  // Un registro: búscalo en la BD y luego verifica el alcance.
  @Get(':id')
  @Requiere(Permiso.ESTUDIANTES_GESTIONAR)
  async ver(@Param('id') id: string, @CurrentUser() usuario: Usuario) {
    const estudiante = await this.estudiantes.buscar(id);
    if (!estudiante) throw new NotFoundException();
    await this.alcance.asegurarEstudiante(usuario, estudiante); // 404 si no es de su IES
    return estudiante;
  }
}
```

### Reglas de oro

1. **Toda ruta** lleva `@Requiere(...)`, `@Can.Anyone()` o `@Public()`. Si no lleva ninguno, responde 403.
2. **Nunca** uses un `iesId`, `rol` o `estudianteId` que venga del body, la query o un header para decidir permisos. Usa `@CurrentUser()` o el registro leído de la BD.
3. Para **un registro** usa `alcance.asegurar...()`. Para **listados** usa `alcance.filtro()`.
4. El rol de un usuario solo se cambia en la base de datos, nunca desde la API pública.

## Puesta en marcha

1. Agrega al `.env`:
   ```
   BETTER_AUTH_URL=http://localhost:3002
   BETTER_AUTH_SECRET=        # genera uno con: openssl rand -base64 48
   TRUSTED_ORIGINS=http://localhost:5173
   DATABASE_URL=postgres://nodejs:123456@localhost:5434/postgres
   ```
2. El módulo **no incluye migraciones**. Deben existir:
   - las tablas de better-auth: `user`, `session`, `account`, `verification` y `jwks`;
   - en `user`, las columnas `role`, `iesId` y `estudianteId`.
3. No hay registro público. Los usuarios (con `role`, y `iesId` o `estudianteId`) se crean por fuera de este módulo, por ejemplo con un seed o con el futuro módulo de gestión de usuarios.

## Frontend

1. Login: `POST /api/auth/sign-in/email` con `credentials: 'include'`.
2. Token: `GET /api/auth/token` (con la cookie del paso 1) devuelve un JWT de 10 minutos.
3. Cada llamada a la API: header `Authorization: Bearer <token>`. Cuando vence, se pide otro (paso 2).

## Pruebas

`npm test` corre:

- `policies/acceso.policy.spec.ts`: las reglas, una por una;
- `auth.integration.spec.ts`: login real, JWT falsificados, permisos, alcance y logout.
