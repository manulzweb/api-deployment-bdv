# Hallazgos de severidad media (P2)

> **CONFIDENCIAL.** Este documento describe debilidades de seguridad de un sistema en uso. NO debe publicarse en un repositorio público ni compartirse fuera del equipo autorizado.

14 hallazgos. Volver al [índice de hallazgos](README.md) | [Registro de riesgos](../risk-register.md) | [Hoja de ruta](../remediation-roadmap.md) | [README](../README.md)

<a id="f-003"></a>

## F-003 - Sin Dependabot/Renovate y alertas de Dependabot deshabilitadas

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-003                                                                                                                                                                                                |
| Título                               | Sin Dependabot/Renovate y alertas de Dependabot deshabilitadas                                                                                                                                       |
| Severidad consolidada                | P2 (Media) - main P2 / develop P2                                                                                                                                                                    |
| Prioridad de remediación             | P2                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-1104                                                                                                                                                                                             |
| OWASP / referencias                  | A06:2021; Scorecard Dependency-Update-Tool                                                                                                                                                           |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DO-003                                                                                                                                                                                               |
| Fase / tipo de remediación           | Fase 1 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- No existe `.github/dependabot.yml` ni `renovate.json` (también en develop).
- `gh api .../dependabot/alerts`: 'Dependabot alerts are disabled for this repository'.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** `ls .github`; `gh api repos/<org>/<repo>/dependabot/alerts`.

### 3. Análisis

**Descripción.** Ni dependencias npm ni GitHub Actions ni imágenes Docker se actualizan automáticamente.

**Causa raíz.** Configuración nunca creada y plan que no expone seguridad avanzada.

**Condiciones de explotación.** Continuo.

**Impacto técnico.** Vulnerabilidades en dependencias dependen solo de `npm audit`/Trivy manual (hoy inactivos por F-001).

**Impacto de negocio.** Exposición prolongada a CVE conocidas.

**Controles existentes.** `npm audit` ejecutado manualmente en la auditoría (develop: 2 high no aplicables, ver F-006).

**Riesgo residual.** Medio.

### 4. Remediación

**Solución recomendada.** Crear `dependabot.yml` (npm en /app, github-actions en /, docker en /app; semanal; agrupar minor/patch) o Renovate; habilitar alertas.

**Alternativas.** Renovate autoalojado.

**Archivos/componentes afectados.** .github/dependabot.yml (nuevo).

**Impacto de la corrección.** PRs periódicos de actualización.

**Esfuerzo estimado.** S (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-001.

**Prueba de regresión.** Verificar que se abre al menos un PR de Dependabot en 7 días.

**Criterios de aceptación.** PRs de actualización creados en 7 días; alertas habilitadas.

---

<a id="f-008"></a>

## F-008 - `TRUST_PROXY_HOPS` por defecto 0 y sin validación en producción: cubo de IP único detrás del proxy

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-008                                                                                                                                                                                                |
| Título                               | `TRUST_PROXY_HOPS` por defecto 0 y sin validación en producción: cubo de IP único detrás del proxy                                                                                                   |
| Severidad consolidada                | P2 (Media) - main P3 / develop P2                                                                                                                                                                    |
| Prioridad de remediación             | P2                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Potencial                                                                                                                                                                                            |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-770, CWE-348, CWE-807                                                                                                                                                                            |
| OWASP / referencias                  | API4:2023, A05:2021                                                                                                                                                                                  |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DX-001, DO-008, API-005, ID-010 (parte proxy), API-004                                                                                                                                               |
| Fase / tipo de remediación           | Fase 0 - Obligatoria antes de producción                                                                                                                                                             |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `app/src/main.ts:23` (`TRUST_PROXY_HOPS ?? 0`), `app.setup.ts:43`, `config/env.schema.ts:28` (opcional también en producción), `.env.example:47-48` comentado.
- develop: `login-throttle.ts:42` (`ip-requests`, 300 por 15 min, `rate-limits.ts:11`) con clave por `req.ip`; con 0 saltos tras Traefik todos comparten la clave.
- main: `forgot-password` limitado a 3/min por IP queda como 3/min global.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** En entorno de pruebas con proxy inverso y `TRUST_PROXY_HOPS` sin definir: 300 logins (con correos inexistentes) desde un cliente deben bloquear el login de otro cliente durante 15 min.

### 3. Análisis

**Descripción.** Detrás de un balanceador con valor 0, `req.ip` es la IP del proxy: 300 peticiones bloquean el login de todos los usuarios 15 min (repetible); con valor mayor al real `X-Forwarded-For` es falsificable. El despliegue real (Dokploy/Traefik) no se pudo verificar.

**Causa raíz.** Variable opcional sin validación ni diagnóstico de arranque.

**Condiciones de explotación.** Despliegue tras proxy con la variable sin definir o mal definida.

**Impacto técnico.** DoS global del login y del flujo de recuperación; rate limit inefectivo o evadible.

**Impacto de negocio.** Indisponibilidad del sistema para todos los usuarios en momentos críticos (cierres de periodo).

**Controles existentes.** develop: la API fija cabecera interna `x-client-ip` desde `req.ip` para better-auth (mitiga API-004).

**Riesgo residual.** Alto en develop si no se configura; estado en producción: No verificado.

### 4. Remediación

**Solución recomendada.** Exigir `TRUST_PROXY_HOPS` en producción (esquema de entorno); documentar saltos reales (Traefik = 1); advertir/fallar si todas las peticiones llegan con la misma IP; prueba con XFF.

**Alternativas.** Leer la IP del cliente desde una cabecera que sobrescribe el proxy.

**Archivos/componentes afectados.** app/src/main.ts, app/src/app.setup.ts, app/src/config/env.schema.ts

**Impacto de la corrección.** Obliga a definir la variable en despliegue.

**Esfuerzo estimado.** S (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Conocer topología real.

**Prueba de regresión.** Unitaria de `configureApp`; e2e `login-throttle` con `trust proxy=1` y XFF distintas.

**Criterios de aceptación.** Arranque en producción sin la variable falla; dos IP distintas en XFF obtienen cubos distintos.

---

<a id="f-010"></a>

## F-010 - Sin MFA para cuentas privilegiadas (ADMIN/SUPERVISOR con alcance global)

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-010                                                                                                                                                                                                |
| Título                               | Sin MFA para cuentas privilegiadas (ADMIN/SUPERVISOR con alcance global)                                                                                                                             |
| Severidad consolidada                | P2 (Media) - main P2 / develop P2                                                                                                                                                                    |
| Prioridad de remediación             | P2                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-308                                                                                                                                                                                              |
| OWASP / referencias                  | A07:2021; ASVS 2.8                                                                                                                                                                                   |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | ID-004                                                                                                                                                                                               |
| Fase / tipo de remediación           | Fase 1 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `better-auth.config.ts:104-122`: plugins jwt y openAPI, sin twoFactor; sin SSO.
- `common/enums/index.ts:45-80`: ADMIN con users:manage, audit-log:view, export, period:reopen, promotion:*; SUPERVISOR y ADMIN con scope GLOBAL.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Revisar configuración; login de ADMIN de pruebas solo con correo y contraseña.

### 3. Análisis

**Descripción.** Autenticación solo por contraseña para cuentas con acceso a datos de menores y de bienestar.

**Causa raíz.** No implementado.

**Condiciones de explotación.** Contraseña comprometida (phishing, reutilización).

**Impacto técnico.** Acceso global y administración de usuarios.

**Impacto de negocio.** Exposición masiva de datos personales y sensibles.

**Controles existentes.** Throttle de login en develop; política de contraseña en reset Nest.

**Riesgo residual.** Medio-alto.

### 4. Remediación

**Solución recomendada.** Plugin `twoFactor` (TOTP) obligatorio para ADMIN/SUPERVISOR o SSO institucional; códigos de recuperación; el JWT solo tras segundo factor.

**Alternativas.** SSO institucional con MFA del proveedor.

**Archivos/componentes afectados.** app/src/modules/auth/config/better-auth.config.ts

**Impacto de la corrección.** Cambio de flujo de login y soporte a usuarios.

**Esfuerzo estimado.** L (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Decisión de producto/IdP.

**Prueba de regresión.** e2e `mfa-required`: login de ADMIN sin segundo factor no genera sesión utilizable.

**Criterios de aceptación.** ADMIN/SUPERVISOR no obtienen sesión sin segundo factor.

---

<a id="f-012"></a>

## F-012 - Un operador de IES puede cambiar el correo de un estudiante y tomar su cuenta vía recuperación pública

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-012                                                                                                                                                                                                |
| Título                               | Un operador de IES puede cambiar el correo de un estudiante y tomar su cuenta vía recuperación pública                                                                                               |
| Severidad consolidada                | P2 (Media) - main P2 / develop P2 (parcialmente mitigado)                                                                                                                                            |
| Prioridad de remediación             | P2                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-639, CWE-640, CWE-284                                                                                                                                                                            |
| OWASP / referencias                  | A01:2021, API5:2023; ASVS 2.5                                                                                                                                                                        |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | ID-003, BL-004, DV-003                                                                                                                                                                               |
| Fase / tipo de remediación           | Fase 0 - Obligatoria antes de producción                                                                                                                                                             |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- main: `beneficiaries.service.ts:129-150` y `:324-338` (`syncStudentAccount`), `prisma-student-account.dao.ts:56-62` (UPDATE de `public."user".email` por SQL), `password-recovery.controller.ts:30-46`.
- develop: `beneficiaries.service.ts:152-153, 203-208, 221-224`: revoca sesiones, credenciales y enlaces del correo anterior; el vector persiste.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Entorno autorizado: operador cambia el correo de un estudiante de prueba a un buzón propio, invoca `forgot-password` y completa el reset.

### 3. Análisis

**Descripción.** El correo es el factor de recuperación y su cambio está en manos de un rol de menor privilegio, sin confirmación del titular ni aviso al correo anterior (en main).

**Causa raíz.** Correo de contacto y de acceso acoplados; STUDENTS_MANAGE incluye el cambio.

**Condiciones de explotación.** Operador (o su cuenta comprometida) de la IES del estudiante.

**Impacto técnico.** Suplantación de estudiantes en autorreportes, evidencias y horas.

**Impacto de negocio.** Pérdida de no repudio; fraude en el flujo de condonación (F-042).

**Controles existentes.** develop: revocación de sesiones/credenciales y auditoría con motivo; alcance limitado a su IES.

**Riesgo residual.** Medio: sin confirmación del nuevo correo.

### 4. Remediación

**Solución recomendada.** Restringir el cambio de correo a ADMIN o exigir confirmación por enlace al correo nuevo antes de aplicar, notificar al anterior, marcar emailVerified=false.

**Alternativas.** Desacoplar correo de contacto del de acceso.

**Archivos/componentes afectados.** app/src/modules/beneficiaries/beneficiaries.service.ts, dao/prisma-student-account.dao.ts

**Impacto de la corrección.** Flujo adicional para el estudiante.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Decisión de negocio sobre confianza en operadores.

**Prueba de regresión.** e2e: operador cambia correo; `forgot-password` al correo nuevo no entrega sesión sin confirmación.

**Criterios de aceptación.** Sin confirmación del titular el correo de acceso no cambia; el anterior recibe aviso.

---

<a id="f-013"></a>

## F-013 - Reset/cambio de contraseña no revoca sesiones existentes

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-013                                                                                                                                                                                                |
| Título                               | Reset/cambio de contraseña no revoca sesiones existentes                                                                                                                                             |
| Severidad consolidada                | P2 (Media) - main P2 / develop mitigado parcialmente (solo reset; residual change-password)                                                                                                          |
| Prioridad de remediación             | Cerrar change-password y verificar en producción (mitigado parcialmente en develop; severidad original P2)                                                                                           |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Mitigado parcialmente (solo reset)                                                                                                                                                                   |
| CWE                                  | CWE-613, CWE-620                                                                                                                                                                                     |
| OWASP / referencias                  | A07:2021; ASVS 3.3                                                                                                                                                                                   |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | ID-002 (y PV-007 potencial)                                                                                                                                                                          |
| Fase / tipo de remediación           | Fase 1 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- main: `better-auth.config.ts:44-57` sin `revokeSessionsOnPasswordReset`; `password-reset-notifier.ts:35-52` (`onPasswordReset`) solo audita.
- develop: `better-auth.config.ts:58-60` `revokeSessionsOnPasswordReset: true`; baja de usuario cierra sesiones. `/change-password` depende de `revokeOtherSessions` enviado por el cliente.
- Revisión independiente: `revokeSessionsOnPasswordReset: true` (`better-auth.config.ts:60`) aplica al reset por `auth.api.resetPassword` y a la ruta nativa; `userLosingSessions` anuncia a la caché Redis (`changing`) antes de reset, cierre de sesión y cambio de contraseña, y la invalidación de caché es robusta (versión, marca de 30 s y `epoch`). **No mitigado:** `change-password` no fuerza `revokeOtherSessions` (la lista `SESSION_ENDING_PATHS` solo invalida la caché). **Sin prueba:** no hay prueba unitaria ni e2e que afirme el 401 tras el reset (búsqueda en `test/` sin coincidencias); el comportamiento de la opción en `better-auth ^1.7.30` no se pudo inspeccionar (sin `node_modules`) y queda No verificado en ejecución. Por eso el estado es "Mitigado parcialmente (solo reset)" y pasa a Fase 1.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Login, reset por token y comprobar que el JWT previo sigue siendo aceptado (main).

### 3. Análisis

**Descripción.** Una cookie de sesión robada sobrevivía al reset de contraseña de la víctima.

**Causa raíz.** Default de la librería no ajustado.

**Condiciones de explotación.** Sesión previamente comprometida.

**Impacto técnico.** Persistencia del atacante tras la recuperación.

**Impacto de negocio.** Cuenta no recuperable de forma efectiva.

**Controles existentes.** develop mitiga el reset.

**Riesgo residual.** Bajo: `change-password` nativo no fuerza revocación.

### 4. Remediación

**Solución recomendada.** Mantener la opción; exponer cambio de contraseña en Nest con `revokeOtherSessions: true` o bloquear la ruta nativa (F-014).

**Alternativas.** Hook de better-auth que revoque en cada cambio.

**Archivos/componentes afectados.** app/src/modules/auth/config/better-auth.config.ts

**Impacto de la corrección.** Ninguno.

**Esfuerzo estimado.** S (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-014.

**Prueba de regresión.** e2e: tras reset, JWT y cookie previos -> 401.

**Criterios de aceptación.** Tras `reset-password` y `change-password` las sesiones previas devuelven 401.

---

<a id="f-024"></a>

## F-024 - Auditoría de la gestión de usuarios fuera de transacción y fail-open

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-024                                                                                                                                                                                                |
| Título                               | Auditoría de la gestión de usuarios fuera de transacción y fail-open                                                                                                                                 |
| Severidad consolidada                | P2 (Media) - main P2 / develop P2                                                                                                                                                                    |
| Prioridad de remediación             | P2                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-778, CWE-223, CWE-362                                                                                                                                                                            |
| OWASP / referencias                  | A09:2021; ASVS 7.1, 7.3                                                                                                                                                                              |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | LG-001, DB-004, ID-014, QA-001 (parte)                                                                                                                                                               |
| Fase / tipo de remediación           | Fase 0 - Obligatoria antes de producción                                                                                                                                                             |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `common/interceptors/audit.interceptor.ts:69-78, 79-112`: registra después del handler; el `catch` solo hace `logger.error`; sin `entityId` solo `warn`.
- `users.controller.ts:66,120,149` (únicos usos de `@Auditable`); `audit.service.ts:30-31` sin `tx`.
- develop: interceptor sin cambios (persiste); `users.e2e-spec.ts:39` mockea `record` como no-op; sin `audit.interceptor.spec.ts`.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** En BD de pruebas con un trigger que haga fallar el INSERT en `audit_logs`: `PATCH /users/:id/status` responde éxito y el cambio queda sin rastro.

### 3. Análisis

**Descripción.** Crear usuario, cambiar rol/IES y activar/desactivar (las operaciones más sensibles de identidad) pueden quedar sin registro; `oldValue` se lee fuera del lock.

**Causa raíz.** Mecanismo interceptor post-hoc frente a servicios de dominio que auditan en transacción.

**Condiciones de explotación.** Fallo del insert de auditoría, caída del proceso o pool agotado.

**Impacto técnico.** Cambios de rol sin rastro.

**Impacto de negocio.** Incumple 'toda acción sensible queda en bitácora'.

**Controles existentes.** Servicios de dominio sí auditan en la misma transacción y fallan cerrado.

**Riesgo residual.** Medio-alto.

### 4. Remediación

**Solución recomendada.** Mover la auditoría de `UsersService` a `AuditLogger.record(entry, tx)` dentro de `withAdminsLocked`, con `oldValue` leído dentro del lock; fail-closed.

**Alternativas.** Interceptor que falle la petición si no puede auditar.

**Archivos/componentes afectados.** app/src/modules/users/users.service.ts, common/interceptors/audit.interceptor.ts

**Impacto de la corrección.** Cambios internos.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Ninguna.

**Prueba de regresión.** e2e con writer que lanza: `PATCH /users/:id/status` deja el usuario sin cambios y responde 5xx; spec del interceptor.

**Criterios de aceptación.** Si el insert de `audit_logs` falla, la operación hace rollback y responde 5xx.

---

<a id="f-028"></a>

## F-028 - PII y texto libre de salud/seguimiento copiados a la bitácora inmutable

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-028                                                                                                                                                                                                |
| Título                               | PII y texto libre de salud/seguimiento copiados a la bitácora inmutable                                                                                                                              |
| Severidad consolidada                | P2 (Media) - main P3 / develop P2                                                                                                                                                                    |
| Prioridad de remediación             | P2                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-532, CWE-359                                                                                                                                                                                     |
| OWASP / referencias                  | A09:2021, A02:2021; Ley 1581/2012 (No verificado contra fuente oficial)                                                                                                                              |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DB-006, LG-005, DP-003, DP-004, DP-014 (parte)                                                                                                                                                       |
| Fase / tipo de remediación           | Fase 1 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- main: `beneficiaries.service.ts:152-153` (`pickChangedFields` guarda fullName, email, phone, sex); `sanitize-audit-value.ts:6-13` solo redacta credenciales.
- develop: `alert-actions.service.ts:170-172` (descripción completa), `tracking-metrics.service.ts:114-126` (merits, observations, recommendations), `risk-overview.service.ts:56-69`, `evidences.service.ts:156-170`, `reason` libres en planes/promociones/estado; `self-report-export.service.ts:98-106` guarda `documentNumber` en `new_value`; `report-export-runner.service.ts:65-73` guarda filtros completos.
- El alta de beneficiario sí minimiza (`auditedRegistration`) y bienestar usa `hasNotes`.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** `PATCH /beneficiaries/:id` con un teléfono de prueba y consultar `old_value/new_value` en `audit_logs`.

### 3. Análisis

**Descripción.** La tabla append-only guarda datos personales y texto libre potencialmente sensible, sin vía de rectificación ni supresión; visible solo a ADMIN por `/audit-entries` (`AUDIT_LOG_VIEW` solo lo tiene ADMIN, ver roles-permissions-matrix.md, sección 5). El riesgo es de minimización y de derechos del titular, no de exposición a operadores.

**Causa raíz.** `sanitize` basado en lista de claves de credenciales; patrón de minimización aplicado solo en algunos módulos.

**Condiciones de explotación.** Edición/consulta de módulos afectados.

**Impacto técnico.** PII y datos de salud inmutables.

**Impacto de negocio.** Dificulta atender derechos del titular (F-032).

**Controles existentes.** Alta y bienestar minimizados; acceso a `/audit-entries` restringido.

**Riesgo residual.** Medio-alto.

### 4. Remediación

**Solución recomendada.** Lista blanca por entidad (nombres de campos cambiados y máscaras/hashes); códigos de motivo en lugar de texto libre; ampliar sanitize con documentNumber, phone, email, fullName, notes, description, observations; POST para filtros con documento; seudonimización/crypto-shredding.

**Alternativas.** Tabla de referencia para anonimizar.

**Archivos/componentes afectados.** app/src/common/utils/sanitize-audit-value.ts, módulos citados

**Impacto de la corrección.** Menos detalle en bitácora.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-032.

**Prueba de regresión.** Integración: ningún valor libre ni documento en `audit_logs` tras PATCH de métricas, acciones de alerta y exportes.

**Criterios de aceptación.** Ninguna fila contiene documento/teléfono/correo ni texto libre en claro.

---

<a id="f-029"></a>

## F-029 - Lecturas de datos personales y sensibles (bienestar, autorreportes, riesgo) sin auditoría de acceso

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-029                                                                                                                                                                                                |
| Título                               | Lecturas de datos personales y sensibles (bienestar, autorreportes, riesgo) sin auditoría de acceso                                                                                                  |
| Severidad consolidada                | P2 (Media) - main P3 / develop P2                                                                                                                                                                    |
| Prioridad de remediación             | P2                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-778, CWE-359                                                                                                                                                                                     |
| OWASP / referencias                  | A09:2021, API1:2023; ASVS 7.1, 8.3                                                                                                                                                                   |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | LG-007, DP-001, DV-010, BL-015                                                                                                                                                                       |
| Fase / tipo de remediación           | Fase 1 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- main: GET de beneficiarios, dashboard y `/audit-entries` sin `@Auditable`; enums `REPORT_EXPORT`/`EVIDENCE_UPLOAD` sin uso.
- develop: `wellbeing.controller.ts:107,158,211`, `self-reports.controller.ts:82,105`, `risk*.controller.ts`, `alert-actions.controller.ts:53,121`, `academic-tracking.controller.ts:74,126` sin auditoría; solo se audita descarga de evidencia y generación de exportes.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Consultar `GET /tracking-records/:id/wellbeing-indicators` como operador y buscar fila READ en `audit_logs`: no existe.

### 3. Análisis

**Descripción.** No se puede responder quién consultó indicadores de salud o respuestas de autorreporte de un estudiante.

**Causa raíz.** La auditoría solo cubre escrituras.

**Condiciones de explotación.** Insider o cuenta comprometida.

**Impacto técnico.** Sin detección de consulta indebida o masiva.

**Impacto de negocio.** Incumple trazabilidad esperada para datos sensibles.

**Controles existentes.** Alcance por IES/rol; descarga de evidencia auditada y fail-closed.

**Riesgo residual.** Medio-alto.

### 4. Remediación

**Solución recomendada.** Acción READ (metadatos: usuario, estudiante, entidad, filtros; sin valores), en tx o fail-closed para detalle sensible y con muestreo en listados; alertas por consultas masivas.

**Alternativas.** Log de acceso en SIEM.

**Archivos/componentes afectados.** app/src/modules/wellbeing, self-reports, risk, alert-actions, academic-tracking

**Impacto de la corrección.** Volumen de auditoría.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-026.

**Prueba de regresión.** e2e: GET de bienestar deja 1 fila READ; con writer que lanza -> 500.

**Criterios de aceptación.** Cada GET de detalle sensible deja fila READ con actor, estudiante e IP.

---

<a id="f-031"></a>

## F-031 - Sin registro de autorización/finalidad ni tratamiento especial de datos sensibles y de posibles menores

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-031                                                                                                                                                                                                |
| Título                               | Sin registro de autorización/finalidad ni tratamiento especial de datos sensibles y de posibles menores                                                                                              |
| Severidad consolidada                | P2 (Media) - main P2 / develop P2 (decisión jurídica y de negocio)                                                                                                                                   |
| Prioridad de remediación             | P2                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Potencial                                                                                                                                                                                            |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-359, CWE-1230                                                                                                                                                                                    |
| OWASP / referencias                  | A04:2021; Ley 1581/2012 arts. 5, 6, 7, 9 y Decreto 1377/2013 (No verificado contra fuente oficial)                                                                                                   |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | PV-002, DP-002                                                                                                                                                                                       |
| Fase / tipo de remediación           | Fase 0 - Decisión de negocio                                                                                                                                                                         |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `prisma/tenant/schema.prisma` Beneficiary: sin consentimiento, versión de aviso, fecha de nacimiento ni representante.
- develop: `wellbeing_indicators.notes`, `self_report_answers.answer_text`, preguntas Q06-Q17 (sueño, alimentación, estado de ánimo, apoyo emocional), `alert_actions.description`, `interviews.content`, evidencias; `docs/business/overview.md` marca el consentimiento como 'No implementado'.
- Diseño funcional s.12 exige consentimiento, acceso restringido y anonimización.
- Alcance del estado (revisión independiente): la ausencia de registro de autorización y finalidad está **Confirmada** (`docs/business/overview.md:62`, "No implementado"). La parte "posibles menores" es una hipótesis **Potencial**: el modelo no almacena fecha de nacimiento, así que no se puede afirmar que existan menores.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Revisión de esquema y servicios: no existe campo ni validación de autorización vigente antes de registrar bienestar/autorreporte.

### 3. Análisis

**Descripción.** Se tratan datos de salud/psicosociales sin registro de autorización ni base para menores.

**Causa raíz.** Requisito transversal sin implementar.

**Condiciones de explotación.** Registro de datos reales.

**Impacto técnico.** Tratamiento sin evidencia de base legal.

**Impacto de negocio.** Riesgo regulatorio y reputacional; los textos legales no se verificaron contra fuente oficial y deben validarse con asesoría jurídica.

**Controles existentes.** Acceso restringido por rol a bienestar; respuestas de autorreporte solo ADMIN/propio.

**Riesgo residual.** Alto hasta decisión jurídica.

### 4. Remediación

**Solución recomendada.** Tabla de autorizaciones (versión del aviso, fecha, canal, representante si menor, revocación), campo de fecha de nacimiento, bloqueo de bienestar/autorreporte sin autorización vigente, política de tratamiento versionada; validar con asesor jurídico (RNBD, encargados, transferencias).

**Alternativas.** Operar solo con datos sintéticos hasta contar con base legal.

**Cierre alternativo (aceptación escrita del riesgo).** El hallazgo puede cerrarse con una decisión escrita del responsable de negocio: "no operar bienestar ni autorreportes con datos reales hasta contar con la autorización y la asesoría jurídica correspondientes".

**Archivos/componentes afectados.** app/prisma/tenant/schema.prisma, módulos wellbeing/self-reports

**Impacto de la corrección.** Cambio de flujo de alta.

**Esfuerzo estimado.** L (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Dictamen jurídico.

**Prueba de regresión.** e2e: registrar bienestar sin autorización vigente -> 409.

**Criterios de aceptación.** No se crea bienestar/autorreporte sin autorización; menores requieren representante.

---

<a id="f-033"></a>

## F-033 - Cifrado en reposo ausente para campos sensibles, evidencias y exportes

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-033                                                                                                                                                                                                |
| Título                               | Cifrado en reposo ausente para campos sensibles, evidencias y exportes                                                                                                                               |
| Severidad consolidada                | P2 (Media) - main P3 / develop P2 (infraestructura No verificada)                                                                                                                                    |
| Prioridad de remediación             | P2                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Potencial                                                                                                                                                                                            |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-311, CWE-312                                                                                                                                                                                     |
| OWASP / referencias                  | A02:2021                                                                                                                                                                                             |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DP-006, DP-012, DP-015 (interviews.content sin API: clasificar y cifrar antes de exponerla)                                                                                                          |
| Fase / tipo de remediación           | Fase 0 - Obligatoria antes de producción (parte A: cifrado de volumen/BD y backups); la parte B (cifrado de campo, evidencias y exportes) va en Fase 3                                               |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- develop: columnas en claro (`wellbeing_indicators.notes/value`, `self_report_answers.answer_text`, `alert_actions.description`, `interviews.content`, `tracking_records.observations`); evidencias en disco con permisos 0700/0600 sin cifrado (`storage/local-file-storage.ts`); exportes XLSX como `bytea` en `public.report_exports.file_data` (24 h); caché Redis con AuthUser (`redis-auth-context-cache.ts:70-95`).
- `docs/security-audit/2026-12-22/security-controls.md:47`: 'Cifrado en reposo: -' (documento previo del repositorio).

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Revisión de esquema y almacenamiento; verificar con DevSecOps el cifrado de volumen/BD en producción.

### 3. Análisis

**Descripción.** Ningún dato sensible está cifrado a nivel de aplicación y no consta cifrado de volumen.

**Causa raíz.** No implementado.

**Condiciones de explotación.** Acceso a volcado, volumen o backup.

**Impacto técnico.** Exposición en claro de datos de salud y evidencias.

**Impacto de negocio.** Agravante regulatorio ante fuga.

**Controles existentes.** Permisos de archivo, acceso por rol.

**Riesgo residual.** Alto sin cifrado de volumen verificado.

### 4. Remediación

**Solución recomendada.** Mínimo: cifrado de volumen/BD y backups verificado en infraestructura; después cifrado de campo (AES-GCM con KMS) para notes/answer_text/description/content y cifrado de evidencias y exportes.

**Alternativas.** Almacenar exportes en objeto cifrado con TTL.

**División en la hoja de ruta (revisión independiente).** La parte A (cifrado de volumen/BD y backups verificado) es la puerta de la Fase 0 y es una decisión de infraestructura; la parte B (cifrado de campo con KMS) es un cambio de aplicación de esfuerzo L y se planifica en Fase 2/3.

**Archivos/componentes afectados.** infraestructura; app/src/modules/storage, reports

**Impacto de la corrección.** Gestión de claves.

**Esfuerzo estimado.** Parte A: S a M; parte B: L (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Datos de infraestructura (Dokploy).

**Prueba de regresión.** Volcado SQL/volumen sin texto plano de campos sensibles.

**Criterios de aceptación.** Parte A (Fase 0, bloqueante): cifrado de volumen/BD y de backups verificado en la infraestructura real. Parte B (Fase 2/3, no bloqueante): campos sensibles, evidencias y exportes cifrados con gestión de claves.

**Nota de estado (22/12/2026, rama improve-v2).** Los exportes XLSX ya no se guardan como `bytea` en `public.report_exports.file_data`: viven en el volumen privado `report_data` (carpeta `0700`, archivos `0600`, nombre = id de la exportación) y se borran al entregarse o a las 24 h. Siguen en claro las demás columnas y los archivos de evidencias citados arriba.

---

<a id="f-034"></a>

## F-034 - SUPERVISOR accede a valores de bienestar por risk-explanations, reportes y tendencia, contra la decisión de diseño

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-034                                                                                                                                                                                                |
| Título                               | SUPERVISOR accede a valores de bienestar por risk-explanations, reportes y tendencia, contra la decisión de diseño                                                                                   |
| Severidad consolidada                | P2 (Media) - main no aplicable / develop P2                                                                                                                                                          |
| Prioridad de remediación             | P2                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | No aplicable                                                                                                                                                                                         |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-285, CWE-213, CWE-200                                                                                                                                                                            |
| OWASP / referencias                  | API3:2023, API5:2023; ASVS 4.1                                                                                                                                                                       |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DP-005, DV-015, DP-007 (tendencia), DP-008                                                                                                                                                           |
| Fase / tipo de remediación           | Fase 0 - Obligatoria antes de producción                                                                                                                                                             |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `risk/controllers/risk-explanation.controller.ts:37-38` (STUDENTS_VIEW: ADMIN, SUPERVISOR, IES_OPERATOR) devuelve por dimensión WELLBEING/LIFE_PROJECT `indicator` y `actual` (1..5); `test/academic-tracking.e2e-spec.ts:514-516` afirma 200 para supervisor.
- Contradice decisions.md D-4 y `specs/security.md`. `reports/dao/report-query.ts:36-38,62-74` y `report-columns.ts:158-162`: reporte RISK con bienestar, proyecto de vida, `merits`, `review_notes` con nombre y documento; mapper de seguimiento devuelve observaciones al SUPERVISOR; autorreporte SUMMARY con tendencia.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Como SUPERVISOR de pruebas: `GET /beneficiaries/:id/risk-explanations` y exportar reporte RISK.

### 3. Análisis

**Descripción.** El permiso EXPORT/STUDENTS_VIEW sortea la política que separa el dato de bienestar.

**Causa raíz.** Permisos genéricos y mappers que no filtran por dimensión.

**Condiciones de explotación.** Cuenta SUPERVISOR (alcance global).

**Impacto técnico.** Lectura de valores de salud física/emocional de cualquier beneficiario.

**Impacto de negocio.** Incumplimiento de la política propia de acceso restringido.

**Controles existentes.** `appliedRules` solo ADMIN; bienestar directo solo ADMIN/operador.

**Riesgo residual.** Alto hasta decisión de producto.

### 4. Remediación

**Solución recomendada.** Decidir si el nivel agregado es visible al supervisor; ocultar indicadores de WELLBEING/LIFE_PROJECT (solo nivel) y columnas/textos libres sin permiso `wellbeing:view`; alinear specs y tests.

**Alternativas.** Documentar por escrito que el supervisor puede ver niveles de bienestar.

**Archivos/componentes afectados.** app/src/modules/risk/**, reports/**, academic-tracking mapper

**Impacto de la corrección.** Vistas distintas por rol.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Decisión de producto/jurídica.

**Prueba de regresión.** e2e: SUPERVISOR no ve `physical_health`/`emotional_social` ni columnas de bienestar.

**Criterios de aceptación.** La respuesta/export del SUPERVISOR no contiene indicadores ni texto libre de bienestar.

---

<a id="f-042"></a>

## F-042 - Horas ejecutadas del plan de condonación autoreportadas, sin validación y sin posibilidad de corrección

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-042                                                                                                                                                                                                |
| Título                               | Horas ejecutadas del plan de condonación autoreportadas, sin validación y sin posibilidad de corrección                                                                                              |
| Severidad consolidada                | P2 (Media) - main no aplicable / develop P2                                                                                                                                                          |
| Prioridad de remediación             | P2                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | No aplicable                                                                                                                                                                                         |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-840, CWE-20, CWE-345                                                                                                                                                                             |
| OWASP / referencias                  | API6:2023, A04:2021                                                                                                                                                                                  |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DV-001                                                                                                                                                                                               |
| Fase / tipo de remediación           | Fase 0 - Obligatoria antes de producción                                                                                                                                                             |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `condonation-plans/schemas/record-execution.schema.ts:8` (`executedOn: z.iso.date()` sin rango), `schemas/hours.schema.ts` (máx. 2000 por registro, sin tope acumulado), `services/plan-executions.service.ts:39-41`, `plan-execution.controller.ts:31-32` (PLAN_ACTIVITIES_RECORD lo tienen STUDENT e IES_OPERATOR), `services/closure.service.ts:20-29`.
- Sin trigger sobre `activity_executions` ni endpoint de anulación; la evidencia exigida al cierre no se enlaza a las ejecuciones; `/evaluate` no exige horas.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** En entorno de pruebas, registrar una ejecución de 2000 h con fecha futura y cerrar el plan.

### 3. Análisis

**Descripción.** La métrica que habilita la condonación la escribe el propio beneficiario sin validación por registro y es permanente.

**Causa raíz.** Falta de verificación independiente y de reglas de rango.

**Condiciones de explotación.** Estudiante u operador con plan APPROVED/IN_PROGRESS.

**Impacto técnico.** `completedHours` arbitrario.

**Impacto de negocio.** Condonación de deuda concedida sobre horas no verificadas.

**Controles existentes.** Evaluación por Secretaría y cierre por ADMIN (humanos, sin datos fiables).

**Riesgo residual.** Alto.

### 4. Remediación

**Solución recomendada.** Validar `executedOn` dentro del plan y no futura; tope por actividad y diario; estado de verificación por ejecución cambiado por un revisor distinto; anulación con motivo (soft-void); `assertClosureReady` suma solo horas verificadas.

**Alternativas.** Ligar cada ejecución a evidencia.

**Cierre alternativo (aceptación escrita del riesgo).** Mientras no se implemente la verificación, el responsable de negocio puede aceptar por escrito que las horas son autodeclaradas, dado el control compensatorio de la evaluación humana y del cierre solo por ADMIN (`closure.service.ts:20-29`).

**Archivos/componentes afectados.** app/src/modules/condonation-plans/**

**Impacto de la corrección.** Flujo de verificación adicional.

**Esfuerzo estimado.** L (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Decisión de negocio sobre verificación.

**Prueba de regresión.** Fechas límite, exceso sobre `committedHours` y cierre con horas no verificadas (409).

**Criterios de aceptación.** Ejecuciones inválidas responden 400/409; las no verificadas no suman; las anuladas se conservan.

---

<a id="f-046"></a>

## F-046 - Filtros de contenido activo de PDF y DOCX eludibles (PoC en PDF; DOCX reproducido a nivel de expresión regular)

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-046                                                                                                                                                                                                |
| Título                               | Filtros de contenido activo de PDF y DOCX eludibles (PoC en PDF; DOCX reproducido a nivel de expresión regular)                                                                                      |
| Severidad consolidada                | P2 (Media) - main no aplicable / develop P2                                                                                                                                                          |
| Prioridad de remediación             | P2                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | No aplicable                                                                                                                                                                                         |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-693, CWE-434                                                                                                                                                                                     |
| OWASP / referencias                  | A04:2021, A08:2021; ASVS 12.2                                                                                                                                                                        |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DX-002 (PDF); ampliado por la revisión independiente (N-1: DOCX y segundo bypass de PDF); el inventario del equipo lo reporta como F-CON-01, F-CON-02 y F-SEC-01                                     |
| Fase / tipo de remediación           | Fase 0 - Obligatoria antes de producción                                                                                                                                                             |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `modules/evidences/rules/pdf-content.ts:48` (`DICTIONARY_WINDOW = 2048`), `:71`, `:114-118`: si `/Type /ObjStm` queda fuera de los 2048 caracteres previos a `stream`, el stream no se infla ni inspecciona.
- PoC ejecutado con la función real `checkPdf` y fflate 0.8.4 (fuera del repositorio, en el scratchpad de la auditoría): PDF con `/OpenAction` a JavaScript dentro de un ObjStm Flate con diccionario corto -> rechazado; el mismo PDF con relleno de 2200 caracteres tras `/Type /ObjStm` -> aceptado.
- Segundo bypass de PDF: `pdf-content.ts:45` define `STREAM_START = /stream\r?\n/g` (uso en `:101-103`); un `stream` seguido de espacio antes del salto de línea no se reconoce como inicio de stream y el object stream comprimido no se inspecciona (reproducido por el equipo, F-SEC-01; no re-ejecutado por la revisión independiente).
- Bypass de DOCX (revisión independiente, N-1): `office-content.ts:37-39` (`RELATIONSHIP = /<Relationship\b([^>]*)\/?>/g` y `attribute()`, que solo lee comillas dobles), `:101-112` (`strFromU8(data, true)` decodifica como UTF-8 y recorre las partes `.rels`) y `:137-148` (`hasDdeField`). No se detectan: atributos con comillas simples (`TargetMode='External'`), un elemento con prefijo de espacio de nombres (`<r:Relationship>`), un `>` dentro de un valor de atributo y partes XML en UTF-16. Reproducido con una copia literal del código a nivel de expresión regular (control con comillas dobles: "external refs"; con comillas simples, prefijo o `>` en valor: aceptado); **no se ejecutó con fflate**, por lo que el estado del DOCX es Confirmado a nivel de expresión regular. El inventario previo del equipo ya lo reportaba como reproducido (F-CON-02).

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Reproducir en entorno autorizado con un PDF de prueba inocuo que contenga una acción JavaScript benigna y relleno >2048 en el diccionario del ObjStm; comprobar `checkPdf`.

### 3. Análisis

**Descripción.** Un estudiante (EVIDENCE_UPLOAD) puede subir un PDF con JavaScript/Launch/SubmitForm, o un DOCX con plantilla remota o campos DDE, que revisores abrirán en su visor o procesador de texto.

**Causa raíz.** Listas negras heurísticas: ventana fija de 2048 caracteres y exigencia de `stream` + salto de línea en PDF; expresiones regulares que solo reconocen comillas dobles, sin prefijos de espacio de nombres y con UTF-8 en DOCX.

**Condiciones de explotación.** Cuenta de estudiante u operador.

**Impacto técnico.** PDF o DOCX activos almacenados y servidos.

**Impacto de negocio.** Riesgo para el equipo del revisor (ADMIN/SUPERVISOR).

**Controles existentes.** Descarga `attachment`, `nosniff`, CSP sandbox, nombre UUID; sin ejecución en servidor.

**Riesgo residual.** Medio-alto hasta corregir; posibles bypass adicionales (`/Crypt`, `/Filter` en array) No verificados.

### 4. Remediación

**Solución recomendada.** Cubrir PDF y DOCX (Fase 0 cubre ambos formatos). No depender de lista negra: parsear con un parser real o rechazar cualquier ObjStm/flujo no analizable; mínimo detectar `/ObjStm` en todo el documento y limitar longitud del diccionario; aplanar/rasterizar (CDR) y escanear antimalware (F-047).

**Alternativas.** Rechazar PDF y aceptar solo imágenes.

**Archivos/componentes afectados.** app/src/modules/evidences/rules/pdf-content.ts, app/src/modules/evidences/rules/office-content.ts

**Impacto de la corrección.** Posibles falsos rechazos.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-047.

**Prueba de regresión.** Añadir el PoC a `pdf-content.spec.ts` (diccionario > 2 KiB, `/Filter` array, `/Crypt`, `/Type` tras padding, `stream` + espacio) y casos equivalentes a `office-content.spec.ts` (comillas simples, `<r:Relationship>`, `>` en un valor, UTF-16).

**Criterios de aceptación.** El PoC de PDF devuelve `ok:false`; los casos adicionales (PDF y DOCX, incluidos `stream` + espacio, comillas simples, prefijo de espacio de nombres, `>` dentro de un atributo y partes XML en UTF-16) también se rechazan.

---

<a id="f-048"></a>

## F-048 - Sin cuota de almacenamiento ni límites por subida: agotamiento de disco y de semáforos de subida

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-048                                                                                                                                                                                                |
| Título                               | Sin cuota de almacenamiento ni límites por subida: agotamiento de disco y de semáforos de subida                                                                                                     |
| Severidad consolidada                | P2 (Media) - main no aplicable / develop P2                                                                                                                                                          |
| Prioridad de remediación             | P2                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | No aplicable                                                                                                                                                                                         |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-770, CWE-400                                                                                                                                                                                     |
| OWASP / referencias                  | API4:2023                                                                                                                                                                                            |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DX-004, DX-005, DV-019 (parte)                                                                                                                                                                       |
| Fase / tipo de remediación           | Fase 0 - Obligatoria antes de producción                                                                                                                                                             |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `evidences.controller.ts:107` (60 peticiones/min por cuenta), `config/file-storage.ts:12` (10 MiB), `:15` (`FILE_REQUESTS_PER_MINUTE = 60`), `local-file-storage.ts` sin cuota; volumen `evidence_data` sin tamaño; sin endpoint ni job de borrado; huérfanos si el proceso cae entre escritura y transacción (`evidences.service.ts:87-107`).
- `concurrency-limit.interceptor.ts` (permiso tomado antes de leer el cuerpo), `config/file-storage.ts:23` (capacidad 8). `main.ts:34-35` solo fija `keepAliveTimeout` y `headersTimeout`; según la revisión independiente Node 22 aplica por defecto un `requestTimeout` de 300 s (comportamiento de la plataforma, no verificado en ejecución), de modo que 8 subidas lentas agotan los permisos de la instancia solo si el atacante repite la subida cada ~5 min.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** En entorno aislado: ~600 MiB/min por cuenta; 8 subidas a 1 byte/s ocupan todos los permisos.

### 3. Análisis

**Descripción.** Una cuenta de estudiante puede llenar el volumen o bloquear subidas e importaciones de toda la instancia.

**Causa raíz.** Sin cuota ni timeouts de recepción.

**Condiciones de explotación.** Cuenta autenticada con EVIDENCE_UPLOAD.

**Impacto técnico.** La API deja de poder escribir (y PostgreSQL/logs si comparten disco).

**Impacto de negocio.** Indisponibilidad de subidas.

**Controles existentes.** 60 req/min, 10 MiB, 8 subidas concurrentes; `requestTimeout` por defecto de Node (300 s).

**Riesgo residual.** Alto.

### 4. Remediación

**Solución recomendada.** Cuota por beneficiario/periodo/IES (conteo y bytes); límite de subidas por cuenta mucho menor; timeout de recepción por ruta y permisos por usuario; alerta de uso de disco; limpieza de huérfanos; tamaño del volumen.

**Alternativas.** Almacenamiento de objetos con cuotas.

**Archivos/componentes afectados.** app/src/modules/evidences/**, storage, common/interceptors/concurrency-limit.interceptor.ts, docker-compose.yml

**Impacto de la corrección.** Límites operativos.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-050.

**Prueba de regresión.** Subida 51 de un beneficiario -> 409/413; cuerpo lento libera el permiso en N s.

**Criterios de aceptación.** Cuota aplicada y alertas de disco configuradas. Criterio mínimo para la Fase 0: alerta de uso de disco y cuota por cuenta.
