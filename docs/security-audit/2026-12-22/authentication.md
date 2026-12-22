# Seguridad de autenticación

> **CONFIDENCIAL.** Documento de una auditoría de seguridad autorizada. Uso restringido al equipo del proyecto y a quienes éste autorice. No contiene secretos ni datos personales. Es el resultado de una revisión estática de solo lectura (no se ejecutó la aplicación ni las pruebas) y no sustituye pruebas dinámicas ni asesoría jurídica.
>
> Versiones auditadas: `main` @ `4c8631c` y `origin/develop` @ `f967dee`. Estados usados: Confirmado, Potencial, Mitigado, No verificado, No aplicable.

## 1. Alcance y limitaciones

- Cubre registro, login, emisión de JWT, recuperación e invitación de contraseña, política de contraseñas, MFA, protección contra fuerza bruta y rutas nativas de better-auth.
- `app/node_modules` no existía en la copia auditada: el comportamiento interno de better-auth 1.7.30, `@nestjs/authentication`, csrf-csrf y `@nestjs/throttler` se infirió del repositorio y de los tests; todo lo que depende de valores por defecto de la librería queda como Potencial o No verificado.
- No hay frontend ni infraestructura real (proxy, TLS, dominios) en el repositorio.
- Sin pretensión de cobertura total: los controladores de dominio solo se revisaron para inferir el alcance de acceso.

## 2. Diseño real de la autenticación

| Aspecto           | Implementación observada                                                                                                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mecanismo         | Correo + contraseña con better-auth. Registro público deshabilitado (`disableSignUp: true`); las cuentas las crea un ADMIN (`/users`) o nacen con el beneficiario (estudiante). |
| Sesión            | Cookie de sesión de better-auth (HttpOnly) + JWT corto (10 min, EdDSA) emitido por `POST /api/v1/auth/refresh`. Ver `session-management.md`.                                    |
| JWT               | Solo EdDSA/Ed25519; `iss`, `aud`, `exp`, `iat`, `sub`, `sid` obligatorios; tolerancia 5 s; sin rol en el token (el rol, estado e IES se leen de la base en cada petición).      |
| Cuentas inactivas | Hook `session.create.before` rechaza el login de usuarios no ACTIVE; la desactivación borra sus sesiones en la misma transacción.                                               |
| Recuperación      | `forgot-password` (3/min por IP) → enlace de un solo uso, 15 min → `reset-password` (5/min por IP). Respuesta uniforme.                                                         |
| Invitación        | El ADMIN crea el usuario sin contraseña; se emite un token de 48 h en la tabla `verification` y se envía el enlace a `FRONTEND_URL`.                                            |
| MFA / SSO         | Ninguno (solo plugins `jwt` y `openAPI`).                                                                                                                                       |

Flujo completo en `diagrams/authentication-flow.md`.

## 3. Estado por tema (main frente a develop)

| ID                         | Tema                                                                                            | Sev. (origen) | `main`                                                 | `develop`                                                                                                                                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------- | ------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID-001 / API-001 / LG-011  | Login sin límite dedicado contra fuerza bruta (solo 100 req/s por IP)                           | P1 / P2 / P2  | **Confirmado**                                         | **Mitigado**: `login-throttle.ts` (3 intentos por correo / 15 min, 30 fallos por IP con retardo, 300 peticiones por IP / 15 min, claves con HMAC, respuesta 429 con `Retry-After`, ambas rutas de login). Residual: DX-001, DX-013 |
| DX-001                     | Cubo de login por IP compartido tras el proxy si `TRUST_PROXY_HOPS=0`                           | P2            | No aplicable (el límite no existía)                    | **Confirmado** en código; impacto en producción Potencial                                                                                                                                                                          |
| DX-013                     | Bloqueo de la cuenta de otra persona durante 15 min (riesgo aceptado en `tasks.md`)             | P3            | No aplicable                                           | **Confirmado**                                                                                                                                                                                                                     |
| ID-002                     | El reset de contraseña no revoca sesiones                                                       | P2            | Confirmado (config) / Potencial (efecto)               | **Mitigado** (`revokeSessionsOnPasswordReset: true`). `/api/auth/change-password` depende de `revokeOtherSessions` que envía el cliente: no forzado                                                                                |
| ID-003 / BL-004 / DV-003   | Un IES_OPERATOR cambia el correo del estudiante y toma su cuenta vía recuperación pública       | P2 / P3 / P2  | **Confirmado** (flujo en código)                       | **Confirmado**; mejora parcial: revoca sesiones, credenciales y enlaces del correo anterior. El vector sigue abierto                                                                                                               |
| ID-004                     | Sin MFA para ADMIN/SUPERVISOR                                                                   | P2            | **Confirmado** (ausencia)                              | No verificado (no se reportó cambio)                                                                                                                                                                                               |
| ID-005 / API-002 / API-003 | Rutas nativas `/api/auth/*` omiten política de contraseña, throttle de Nest, zod y auditoría    | P3 / P2 / P3  | **Confirmado**                                         | **Parcial**: `/update-user` deshabilitado (`disabledPaths`), sign-in cubierto por `LoginThrottle`; el resto sigue con límite en memoria (DX-007). Política de contraseña en ruta nativa: No verificado                             |
| ID-006 / LG-002            | Eventos de autenticación sin auditoría persistente                                              | P3 / P2       | **Confirmado**                                         | **Parcial**: solo `logger.warn` con digest HMAC en fallos de login; sin auditoría de login ok/logout/cambio de contraseña ni log de 401/403                                                                                        |
| ID-008 / API-011           | Oráculo de tiempo en `forgot-password` (el SMTP se espera) y falta de límite por correo destino | P3            | Potencial                                              | No verificado                                                                                                                                                                                                                      |
| ID-010 / API-007 / DO-005  | Controles dependientes de `NODE_ENV`                                                            | P3 / P3 / P2  | Confirmado en código; producción No verificado         | **Parcial**: `env.schema.ts` valida enumeración y rechaza valores públicos en producción; `NODE_ENV` sigue siendo opcional (DX-008)                                                                                                |
| ID-012                     | Tokens de reset/invitación en claro, múltiples tokens vivos                                     | P4            | Potencial                                              | No verificado                                                                                                                                                                                                                      |
| ID-015 / DB-015            | Semilla con admin conocido, compose por defecto `development`                                   | P4 / P3       | Potencial (el seed se niega fuera de development/test) | Persistente                                                                                                                                                                                                                        |
| ID-016                     | Detalles de better-auth/JWKS no verificables                                                    | P4            | No verificado                                          | No verificado. API-004 (IP desde `X-Forwarded-For`) **Mitigado** en develop por cabecera interna `x-client-ip`                                                                                                                     |
| ID-011 / DV-016            | Alta o ascenso de ADMIN sin segundo aprobador                                                   | P3 / P3       | Potencial                                              | **Confirmado** (se suma la concentración de funciones de ADMIN)                                                                                                                                                                    |

## 4. Controles efectivos verificados en el repositorio

1. Registro público deshabilitado; rol, estado, IES y `studentId` con `input:false` (la ruta nativa `update-user` rechaza esos campos con 400 en `main`, comprobado por `auth.integration.spec.ts`).
2. Verificación JWT estricta (EdDSA solamente): hay tests de `alg:none`, HS256 con clave pública, clave ajena y payload alterado. Lectura del test, no ejecución.
3. Mensaje uniforme en `forgot-password` y en los errores de reset; enlace construido con `FRONTEND_URL`, no con la cabecera `Origin`.
4. Token de reset de un solo uso y 15 min; invitación de 48 h.
5. Validación de `BETTER_AUTH_SECRET` / `COOKIE_SECRET` (mínimo 32 caracteres) y exigencia de `BETTER_AUTH_URL` y `TRUSTED_ORIGINS` en producción.
6. Los logs de recuperación no incluyen correo ni token (`describeError` redacta correos, URL y tokens).
7. El repositorio nunca almacena ni registra contraseñas; el hash lo gestiona better-auth (algoritmo por defecto de la librería: No verificado en runtime).

## 5. Detalle de los temas principales

### 5.1 Fuerza bruta y límites de intentos (ID-001, API-001, LG-011, DX-001, DX-013)

- `main`: el login solo pasa por el throttle global (`ttl 1000 ms, limit 100`, en memoria del proceso). `auth.api.signInEmail` se llama desde el controlador y no pasa por el limitador HTTP de better-auth. Cada intento ejecuta un hash de contraseña costoso; el impacto de CPU no se midió.
- `develop`: el límite es específico y usa Redis con respaldo en PostgreSQL (ver `redis-security.md`). El riesgo nuevo es operativo: con `TRUST_PROXY_HOPS` sin definir, todos los clientes comparten la IP del proxy y 300 peticiones bloquean el login de toda la plataforma (DX-001).
- Criterio de aceptación sugerido: en producción el arranque falla sin `TRUST_PROXY_HOPS`; dos IP distintas en `X-Forwarded-For` obtienen cubos distintos.

### 5.2 Toma de cuenta del estudiante (ID-003 / BL-004 / DV-003)

El correo es el factor de recuperación y su cambio está en manos de un rol de menor privilegio (IES_OPERATOR con `students:manage`) sin confirmación del titular. Con la recuperación pública (`forgot-password` no exige sesión) el operador fija la contraseña de la cuenta y actúa como el estudiante (autorreportes, evidencias, horas de condonación). La auditoría registra el cambio de correo, pero las acciones posteriores quedan atribuidas al estudiante. Puede ser una decisión de negocio aceptable; si lo es, debe documentarse como riesgo aceptado.

### 5.3 Rutas nativas (ID-005 / API-002 / DX-007)

El handler de better-auth se monta como ruta Express antes del enrutador Nest (`mount-better-auth.ts`), por lo que no actúan el throttle global, el pipe de validación, el interceptor de auditoría ni el CSRF de Nest. El inventario exacto de rutas expuestas es el esperado para better-auth 1.7 y **no se enumeró en runtime** (No verificado). La spec indica que el frontend no usa esas rutas; la remediación recomendada es una lista blanca (`disabledPaths` o filtro en el montaje).

## 6. No verificado / pruebas pendientes

- Algoritmo y parámetros del hash de contraseña, flags reales de cookie, límite nativo de better-auth y comportamiento de `JwksClient` ante `kid` desconocido (posible amplificación): requieren `npm ci` y pruebas dirigidas en un entorno autorizado.
- MFA en develop y política de contraseña por ruta nativa en develop.
- Procedimiento de creación del primer ADMIN en producción: no documentado en el repositorio.

Plan de pruebas de regresión por hallazgo: `security-testing.md`.
