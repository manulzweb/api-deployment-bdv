# Hallazgos de severidad alta (P1)

> **CONFIDENCIAL.** Este documento describe debilidades de seguridad de un sistema en uso. NO debe publicarse en un repositorio público ni compartirse fuera del equipo autorizado.

3 hallazgos. Volver al [índice de hallazgos](README.md) | [Registro de riesgos](../risk-register.md) | [Hoja de ruta](../remediation-roadmap.md) | [README](../README.md)

<a id="f-001"></a>

## F-001 - CI/CD inoperante: ningún control automático (CodeQL, Gitleaks, Trivy, tests, lint) se ejecuta

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-001                                                                                                                                                                |
| Título                               | CI/CD inoperante: ningún control automático (CodeQL, Gitleaks, Trivy, tests, lint) se ejecuta                                                                        |
| Severidad consolidada                | P1 (Alta) - main P1 / develop P1                                                                                                                                     |
| Prioridad de remediación             | P1                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                           |
| CWE                                  | CWE-693                                                                                                                                                              |
| OWASP / referencias                  | A04:2021, A06:2021; CI/CD-SEC-1; Scorecard CI-Tests                                                                                                                  |
| CVSS v4.0                            | No calculado: es un fallo de control de entrega (facturación de la organización en GitHub), no una vulnerabilidad de la aplicación; no hay un vector CVSS aplicable. |
| IDs originales (informes de agentes) | DO-001 (DO-001 persistente en develop según develop-infra)                                                                                                           |
| Fase / tipo de remediación           | Fase 0 - Obligatoria antes de producción                                                                                                                             |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `gh run list`: 33 de los últimos 40 runs en failure; los 7 exitosos son del 17-18/12/2026 (anteriores al 2026-12-19). El código fusionado antes de esa fecha sí pasó verificación automática; lo que no ha pasado es todo lo posterior. Es un fallo administrativo (facturación) que se corrige con una sola acción y no una vulnerabilidad de la aplicación; se mantiene P1 por ser un control de entrega que condiciona a todos los demás.
- Runs del 2026-12-21 (Build, CodeQL, Security/Gitleaks/Trivy, Quality Gate, Commit Validation): jobs con 0 steps; anotación 'The job was not started because recent account payments have failed or your spending limit needs to be increased'.
- Merges #67 a #71 a main pese a checks en rojo. `git diff main origin/develop -- .github` vacío: sin cambios en develop.
- `.github/SECURITY.md` afirma que cada PR pasa por Gitleaks, Trivy y CodeQL.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Con acceso de lectura a Actions: `gh run list --limit 40` y `gh run view <id>` sobre un run reciente; comprobar jobs sin steps.

### 3. Análisis

**Descripción.** Los 6 workflows de CI no arrancan por un bloqueo de facturación de la organización. SAST, escaneo de secretos, SCA, lint, pruebas y contrato OpenAPI no se ejecutan, y main/develop reciben merges sin verificación.

**Causa raíz.** Bloqueo de facturación/límite de gasto de la organización y ausencia de un mecanismo que impida fusionar con checks en rojo o ausentes (ver F-002).

**Condiciones de explotación.** Permanente mientras la facturación siga bloqueada; afecta a todo commit desde 2026-12-19.

**Impacto técnico.** Código y dependencias llegan a main/develop sin SAST, secretos ni pruebas; los hallazgos de este informe sobre pruebas (F-025) no se detectarían en CI.

**Impacto de negocio.** Falsa sensación de control (la política documentada no se cumple); riesgo de despliegue de código sin verificar a producción.

**Controles existentes.** Los workflows están bien diseñados (permisos mínimos, sin pull_request_target), pero hoy no corren. Husky local es evitable.

**Riesgo residual.** Alto hasta restaurar CI y revisar retroactivamente los commits fusionados desde 2026-12-19.

### 4. Remediación

**Solución recomendada.** Restaurar facturación/límite de gasto; añadir alerta cuando un check no arranque; ejecutar el pipeline completo sobre el HEAD de develop y main y revisar retroactivamente los commits fusionados desde 2026-12-19.

**Alternativas.** Ejecutar los mismos controles en un runner propio o local (gitleaks, trivy, `npm run` de calidad) como medida temporal documentada.

**Archivos/componentes afectados.** .github/workflows/*.yml (sin cambios de código); configuración de la organización en GitHub.

**Impacto de la corrección.** Sin impacto funcional. Coste de facturación.

**Esfuerzo estimado.** S (acción administrativa) + M (revisión retroactiva) (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Administrador de la organización GitHub.

**Prueba de regresión.** PR de prueba que muestre los 6 workflows ejecutándose con steps.

**Criterios de aceptación.** Último run de los 6 workflows en success sobre develop y main; `gh run list --limit 10` sin jobs de 0 steps; revisión retroactiva documentada.

---

<a id="f-002"></a>

## F-002 - Protección de ramas, rulesets y CODEOWNERS no exigibles ni verificados

### 1. Identificación

| Campo                                | Valor                                                                                                                                                          |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-002                                                                                                                                                          |
| Título                               | Protección de ramas, rulesets y CODEOWNERS no exigibles ni verificados                                                                                         |
| Severidad consolidada                | P1 (Alta, provisional: asumido) - main P1 / develop P1                                                                                                         |
| Prioridad de remediación             | P1 (provisional)                                                                                                                                               |
| Estado en main (4c8631c)             | No verificado                                                                                                                                                  |
| Estado en develop (f967dee)          | No verificado                                                                                                                                                  |
| CWE                                  | CWE-284                                                                                                                                                        |
| OWASP / referencias                  | CI/CD-SEC-1; Scorecard Branch-Protection, Code-Review                                                                                                          |
| CVSS v4.0                            | No calculado: es un control de gobierno del repositorio que no se pudo verificar por falta de permisos de administrador; no hay un vector técnico que puntuar. |
| IDs originales (informes de agentes) | DO-002                                                                                                                                                         |
| Fase / tipo de remediación           | Fase 0 - Obligatoria antes de producción                                                                                                                       |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `gh api repos/.../branches/main/protection` devuelve 404 (sin permisos de administrador no distingue 'sin protección' de 'sin permiso').
- `gh api .../rulesets` devuelve 403 'Upgrade to GitHub Pro or make this repository public': repositorio privado en un plan sin reglas de rama.
- Merges a main con checks en rojo (ver F-001).
- .github/CODEOWNERS cubre workflows, husky, package.json y lockfile, pero no `app/src`, Dockerfile, docker-compose.yml ni `prisma/`.
- **Etiqueta: P1 provisional (asumido).** El estado es No verificado, pero se cuenta como P1 abierto en los totales por prudencia, hasta que un administrador lo compruebe. A favor de mantenerlo: en repositorios privados del plan Free no existe protección de ramas ni rulesets (403 "Upgrade to GitHub Pro") y los merges #67 a #71 con checks en rojo son evidencia indirecta de que no se exigen. En contra: la API responde un 404 genérico que no distingue "sin protección" de "sin permiso". Si un administrador confirma que la protección existe, el hallazgo baja a P2 o se descarta.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Un propietario revisa Settings > Branches y ejecuta `gh api repos/<org>/<repo>/branches/main/protection` con rol admin.

### 3. Análisis

**Descripción.** No se puede demostrar que main/develop exijan PR, revisiones, code owners ni status checks; la evidencia indirecta (merges con checks rojos) sugiere que no.

**Causa raíz.** Plan de GitHub sin reglas de rama en repositorio privado y falta de verificación con permisos de administrador.

**Condiciones de explotación.** Cualquier usuario con permiso de escritura.

**Impacto técnico.** Push directo o merge sin revisión ni checks a las ramas que llegan a producción.

**Impacto de negocio.** Compromiso de la cadena de entrega por una cuenta con escritura; sin trazabilidad de aprobaciones.

**Controles existentes.** CODEOWNERS parcial (efectivo solo si se exige revisión de code owners).

**Riesgo residual.** No verificado; se asume alto.

### 4. Remediación

**Solución recomendada.** Habilitar protección (plan que lo permita o repositorio público): exigir PR, 1-2 aprobaciones, code owners, status checks (Quality Gate, Gitleaks, CodeQL Analysis), rama actualizada, sin force-push, incluir administradores; ampliar CODEOWNERS (auth, prisma, Dockerfile, compose, .github/**); proteger tags v*.

**Alternativas.** Si el plan no lo permite: flujo con repositorio espejo/organización con plan Team.

**Archivos/componentes afectados.** Configuración de GitHub; .github/CODEOWNERS.

**Impacto de la corrección.** Fricción en el flujo de merge.

**Esfuerzo estimado.** S (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-001 (los checks deben poder ejecutarse para ser exigidos).

**Prueba de regresión.** Intento de push directo a main desde una cuenta sin bypass debe ser rechazado.

**Criterios de aceptación.** `gh api` con admin devuelve required_status_checks y required_pull_request_reviews; push directo rechazado.

---

<a id="f-007"></a>

## F-007 - Login sin throttle dedicado ni bloqueo por cuenta (fuerza bruta y agotamiento de CPU)

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-007                                                                                                                                                                                                |
| Título                               | Login sin throttle dedicado ni bloqueo por cuenta (fuerza bruta y agotamiento de CPU)                                                                                                                |
| Severidad consolidada                | P1 (Alta) - main P1 / develop mitigado                                                                                                                                                               |
| Prioridad de remediación             | Verificación en producción (mitigado en develop; severidad original P1)                                                                                                                              |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Mitigado                                                                                                                                                                                             |
| CWE                                  | CWE-307, CWE-799, CWE-770                                                                                                                                                                            |
| OWASP / referencias                  | API2:2023, API4:2023, A07:2021; ASVS 2.2                                                                                                                                                             |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | ID-001, API-001, LG-011 (+ API-004 y DO-007 en lo relativo a login)                                                                                                                                  |
| Fase / tipo de remediación           | Fase 1 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- main: `app/src/config/throttle.ts:8` (100 req/s por IP o usuario), `auth.controller.ts:42-61` sin `@Throttle`; `test/throttle.e2e-spec.ts:21-27` confirma el cupo genérico.
- develop: `login-throttle.ts` (3 por correo/15 min, 30 fallos por IP con retardo, 300 req/IP), cubre `/api/v1/auth/login` y `/api/auth/sign-in/email`, JSON-only 415, claves y logs con HMAC; e2e `login-throttle` (4 casos).
- Revisión independiente (estática): `assertAllowed` (`login-throttle.ts:39-51`) reserva el intento antes de verificar la contraseña (`ip-requests` 300/15 min, correo 3/15 min, `ip-failures` con retardo creciente); cubre `/api/v1/auth/login` y `/api/auth/sign-in/email`; la IP sale de `x-client-ip`, que la API sobrescribe desde `req.ip`; es fail-closed (Redis, luego PostgreSQL; si ambos fallan, el login se rechaza). Estado: **Mitigado en código, no verificado en producción** (sin prueba e2e ejecutada). Matices: los inicios de sesión correctos también consumen `ip-requests` (ver F-068); el límite por correo habilita F-009; `/change-password` y `/reset-password` nativos no tienen throttle propio (F-014).

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Entorno autorizado: 6 intentos fallidos al mismo correo en 1 minuto; en main no hay 429, en develop sí. Medir CPU solo en entorno de pruebas.

### 3. Análisis

**Descripción.** En main el login solo estaba limitado a 100 req/s por IP y cada intento ejecuta scrypt; sin bloqueo por cuenta, delay ni CAPTCHA; cuentas ADMIN/SUPERVISOR sin MFA (F-010).

**Causa raíz.** Se delegó la protección de fuerza bruta al throttle global y a defaults de better-auth.

**Condiciones de explotación.** Atacante anónimo con una o varias IP.

**Impacto técnico.** Password spraying/credential stuffing a ~100 intentos/s por IP; posible saturación de CPU.

**Impacto de negocio.** Toma de cuentas administrativas con acceso global a datos de beneficiarios.

**Controles existentes.** develop: control compartido Redis con respaldo PostgreSQL, fail-closed si ambos fallan.

**Riesgo residual.** Residual en develop: F-008 (IP del proxy) y F-009 (bloqueo dirigido).

### 4. Remediación

**Solución recomendada.** Ya implementado en develop. Verificar en producción con `TRUST_PROXY_HOPS` correcto (F-008) y añadir auditoría de intentos fallidos (F-016).

**Alternativas.** CAPTCHA tras N fallos.

**Archivos/componentes afectados.** app/src/modules/auth/** (login-throttle.ts, better-auth.config.ts), app/src/config/rate-limits.ts

**Impacto de la corrección.** Posibles bloqueos legítimos (F-009).

**Esfuerzo estimado.** S (verificación) (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-008.

**Prueba de regresión.** e2e: 6 fallos al mismo correo -> 429 con Retry-After, también por la ruta nativa y con XFF rotatorio.

**Criterios de aceptación.** Tras 3 fallos por correo el login responde 429 con Retry-After en ambas rutas; contador compartido entre réplicas.
