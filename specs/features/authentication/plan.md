# Plan de autenticación y autorización

## Componentes

- `AuthModule.forRoot()` y `AuthController`.
- `createBetterAuth()` y `readAuthConfig()`.
- `JwtSignatureProvider` (capas 1-2).
- `AuthenticatedUserService`, `SessionRepository`, `UserRepository` (capas 3-4).
- `AccessPolicy`, `@RequirePermission` (capa 5) y `ScopeService` (capa 6).
- `mountBetterAuth()` en `main.ts`.

## Pasos

1. Configurar better-auth con Postgres, `disableSignUp` y campos `input: false`.
2. Activar el plugin JWT con EdDSA y `definePayload` solo con `sid`.
3. Verificar firma, emisor, audiencia y claims obligatorios.
4. Leer sesión y usuario de la base de datos en cada petición.
5. Definir la matriz rol → permisos (sección 11).
6. Calcular el alcance por rol.
7. Exponer las rutas de sesión documentadas en Swagger.
8. Probar ataques de firma, permisos, alcance y logout.

## Restricciones

- El rol nunca sale del token ni de la petición.
- Los demás módulos importan solo desde `src/modules/auth/index.ts`.
