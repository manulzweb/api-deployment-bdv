# Hallazgos de severidad baja (P3)

> **CONFIDENCIAL.** Este documento describe debilidades de seguridad de un sistema en uso. NO debe publicarse en un repositorio público ni compartirse fuera del equipo autorizado.

45 hallazgos. Volver al [índice de hallazgos](README.md) | [Registro de riesgos](../risk-register.md) | [Hoja de ruta](../remediation-roadmap.md) | [README](../README.md)

<a id="f-004"></a>

## F-004 - GitHub Actions y contenedores de CI no fijados por SHA/digest

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-004                                                                                                                                                                                                |
| Título                               | GitHub Actions y contenedores de CI no fijados por SHA/digest                                                                                                                                        |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P3 (reducida desde P2 en la revisión independiente)                                                                                                                    |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-829                                                                                                                                                                                              |
| OWASP / referencias                  | CI/CD-SEC-3; Scorecard Pinned-Dependencies                                                                                                                                                           |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DO-004 (+ DO-010/DX-016 en lo relativo a imágenes sin digest)                                                                                                                                        |
| Fase / tipo de remediación           | Fase 2 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- Tags mutables: `actions/checkout@v5` (codeql.yml:19, commit-validation.yml:45, quality-gate.yml:24,48,65, security.yml:18,32,45, release.yml:19), `actions/setup-node@v4`, `github/codeql-action/*@v4`, imagen `ghcr.io/gitleaks/gitleaks:v8.24.3` sin digest.
- Sí están fijados por SHA: trivy-action, sonarqube-scan-action y el checkout de sonarqube.yml (inconsistente).
- Severidad reducida de P2 a P3 en la revisión independiente: las 14 citas de `uses:` se confirmaron, pero el riesgo residual es medio-bajo y los jobs usan `contents: read`; P3 es coherente con F-005.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** `grep -rE 'uses: .*@v[0-9]' .github/workflows`.

### 3. Análisis

**Descripción.** El compromiso de un tag upstream ejecutaría código en CI.

**Causa raíz.** Convención de versiones por tag mayor.

**Condiciones de explotación.** Compromiso de la cadena de suministro de una action.

**Impacto técnico.** Ejecución de código arbitrario en runners con acceso al repositorio.

**Impacto de negocio.** Robo de SONAR_TOKEN o manipulación de la entrega.

**Controles existentes.** Jobs con `contents: read`; SONAR_TOKEN solo en push a develop; sin pull_request_target.

**Riesgo residual.** Medio-bajo.

### 4. Remediación

**Solución recomendada.** Fijar todo a SHA con comentario de versión y digest para gitleaks (Dependabot lo mantiene).

**Alternativas.** Allowlist de actions a nivel de organización.

**Archivos/componentes afectados.** .github/workflows/*.yml

**Impacto de la corrección.** Ninguno funcional.

**Esfuerzo estimado.** S (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-003 recomendada.

**Prueba de regresión.** Linter de workflows (p. ej. pin-github-action) en CI.

**Criterios de aceptación.** `grep -E 'uses: .*@v[0-9]'` sin resultados.

---

<a id="f-005"></a>

## F-005 - Sin SBOM, firma ni provenance; SonarQube y puertas de calidad no bloquean

### 1. Identificación

| Campo                                | Valor                                                                                                                                                        |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ID                                   | F-005                                                                                                                                                        |
| Título                               | Sin SBOM, firma ni provenance; SonarQube y puertas de calidad no bloquean                                                                                    |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P3                                                                                                                             |
| Prioridad de remediación             | P3                                                                                                                                                           |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                   |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                   |
| CWE                                  | CWE-1357                                                                                                                                                     |
| OWASP / referencias                  | CI/CD-SEC-4, CI/CD-SEC-9; SLSA; Scorecard SBOM/Signed-Releases                                                                                               |
| CVSS v4.0                            | No calculado: es una carencia de prácticas de cadena de suministro (SBOM, firma, provenance, puertas de calidad), sin vector técnico de explotación directo. |
| IDs originales (informes de agentes) | DO-011, DO-012                                                                                                                                               |
| Fase / tipo de remediación           | Fase 3 - Recomendada                                                                                                                                         |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- sonarqube.yml:7-9: solo push a develop; quality-gate action comentada (:37-42): nunca bloquea.
- release.yml solo crea un GitHub Release; sin SBOM, attestations, cosign ni build de imagen.
- Sin `timeout-minutes` en varios jobs; sin `.trivyignore`; `.gitleaksignore` con 9 fingerprints descritos como falsos positivos (no validables sin gitleaks).

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Revisar `.github/workflows/sonarqube.yml` y `release.yml`.

### 3. Análisis

**Descripción.** No hay trazabilidad ni integridad de artefactos y la calidad estática no condiciona el merge.

**Causa raíz.** Pipeline mínimo.

**Condiciones de explotación.** Aplica a cada release.

**Impacto técnico.** No se puede verificar procedencia de la imagen/paquete desplegado.

**Impacto de negocio.** Auditabilidad limitada ante incidentes de cadena de suministro.

**Controles existentes.** Quality Gate agregador, Gitleaks con historial completo, Trivy fs/image con exit-code 1 (cuando corren).

**Riesgo residual.** Medio-bajo.

### 4. Remediación

**Solución recomendada.** Generar SBOM (`npm sbom`/syft) y adjuntarlo al release; build de imagen en CI con digest, firma y provenance; ejecutar Sonar en PR/main o retirarlo; activar quality-gate action; añadir `timeout-minutes`.

**Alternativas.** Aceptar riesgo documentado hasta definir despliegue.

**Archivos/componentes afectados.** .github/workflows/*

**Impacto de la corrección.** Tiempo de CI.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-001.

**Prueba de regresión.** Release de prueba con SBOM adjunto.

**Criterios de aceptación.** Release con SBOM y attestation verificable; Sonar gate bloqueante o retirado.

---

<a id="f-006"></a>

## F-006 - Dependencias con advisories en npm audit (main) y residual en develop

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-006                                                                                                                                                                                                |
| Título                               | Dependencias con advisories en npm audit (main) y residual en develop                                                                                                                                |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P4                                                                                                                                                                     |
| Prioridad de remediación             | Verificación en producción (mitigado en develop; severidad original P3)                                                                                                                              |
| Estado en main (4c8631c)             | Potencial                                                                                                                                                                                            |
| Estado en develop (f967dee)          | Mitigado                                                                                                                                                                                             |
| CWE                                  | CWE-1395 (según advisory)                                                                                                                                                                            |
| OWASP / referencias                  | A06:2021; Scorecard Vulnerabilities                                                                                                                                                                  |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DO-009                                                                                                                                                                                               |
| Fase / tipo de remediación           | Fase 2 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- main: `npm audit` completo = 16 (4 high, 9 moderate, 3 low); `--omit=dev` = 6 (2 high, 4 moderate).
- develop: `npm audit --package-lock-only` = 2 high (prisma, mysql2; GHSA-f763-mv98-7rv9), 0 moderate/low; fflate 0.8.4 y overrides glob/minimatch/tmp/undici.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** `cd app && npm audit --omit=dev --json` (requiere red; no ejecutar `audit fix`).

### 3. Análisis

**Descripción.** En main hay advisories con fix disponible; en develop solo quedan los de prisma/mysql2, que no aplican (el proyecto usa PostgreSQL con pg/adapter-pg). Ver falsos positivos descartados en README.

**Causa raíz.** Sin actualización automática (F-003).

**Condiciones de explotación.** Solo explotable si se usa MySQL (no es el caso).

**Impacto técnico.** Bajo.

**Impacto de negocio.** Ruido en escáneres que puede ocultar hallazgos reales.

**Controles existentes.** Lockfile v3 con integridad; `npm ci`; imagen runtime sin gestor de paquetes.

**Riesgo residual.** Bajo. mysql2 se instala en runtime por ser dependencia transitiva marcada prod.

### 4. Remediación

**Solución recomendada.** Documentar excepciones con ID de advisory, fecha y caducidad; `npm audit --omit=dev --audit-level=high` con allowlist en CI; evitar instalar mysql2 en la imagen runtime si es posible.

**Alternativas.** Esperar upgrade upstream de prisma.

**Archivos/componentes afectados.** app/package.json, app/package-lock.json, .github/workflows/quality-gate.yml

**Impacto de la corrección.** Ninguno.

**Esfuerzo estimado.** S (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-001.

**Prueba de regresión.** Job de CI de `npm audit` con allowlist.

**Criterios de aceptación.** `npm audit --omit=dev` sin high/critical explotables; excepciones documentadas.

---

<a id="f-009"></a>

## F-009 - Bloqueo dirigido de cuentas: cualquiera puede bloquear 15 min a otro usuario (incluidos ADMIN)

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-009                                                                                                                                                                                                |
| Título                               | Bloqueo dirigido de cuentas: cualquiera puede bloquear 15 min a otro usuario (incluidos ADMIN)                                                                                                       |
| Severidad consolidada                | P3 (Baja) - main no aplicable / develop P3                                                                                                                                                           |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | No aplicable                                                                                                                                                                                         |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-645, CWE-770                                                                                                                                                                                     |
| OWASP / referencias                  | A07:2021                                                                                                                                                                                             |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DX-013                                                                                                                                                                                               |
| Fase / tipo de remediación           | Fase 2 - Decisión de negocio                                                                                                                                                                         |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `login-throttle.ts:43` reserva el intento por correo antes de verificar la contraseña (3 por 15 min, `rate-limits.ts:8`); `specs/features/platform-security/tasks.md` lo acepta como riesgo.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** En entorno autorizado: 3 intentos fallidos con el correo de una cuenta de pruebas desde otra IP bloquean el login legítimo 15 min.

### 3. Análisis

**Descripción.** El control por correo no considera la IP de origen ni existe desbloqueo administrativo.

**Causa raíz.** Límite por cuenta sin factor de origen; riesgo aceptado en la especificación.

**Condiciones de explotación.** Atacante que conoce el correo de un ADMIN.

**Impacto técnico.** Denegación dirigida de acceso.

**Impacto de negocio.** Imposibilidad de operar en ventanas críticas.

**Controles existentes.** Retraso y respuesta uniforme.

**Riesgo residual.** Medio.

### 4. Remediación

**Solución recomendada.** Límite por (correo, IP) además del por correo o retardo progresivo; notificar al titular; desbloqueo por ADMIN.

**Alternativas.** CAPTCHA/prueba de trabajo.

**Archivos/componentes afectados.** app/src/modules/auth/**/login-throttle.ts

**Impacto de la corrección.** Menor protección frente a ataque distribuido.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-007.

**Prueba de regresión.** e2e: 3 fallos desde una IP no bloquean al titular desde otra.

**Criterios de aceptación.** El titular puede iniciar sesión desde otra IP tras fallos ajenos.

---

<a id="f-011"></a>

## F-011 - Creación/ascenso de ADMIN sin segundo aprobador y concentración de funciones en ADMIN

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-011                                                                                                                                                                                                |
| Título                               | Creación/ascenso de ADMIN sin segundo aprobador y concentración de funciones en ADMIN                                                                                                                |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P3                                                                                                                                                                     |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Potencial                                                                                                                                                                                            |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-269, CWE-862, CWE-1220                                                                                                                                                                           |
| OWASP / referencias                  | API5:2023; ASVS 4.2                                                                                                                                                                                  |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | ID-011, DV-016                                                                                                                                                                                       |
| Fase / tipo de remediación           | Fase 2 - Decisión de negocio                                                                                                                                                                         |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `users.service.ts:30-45`, `schemas/create-user.schema.ts` (ASSIGNABLE_ROLES incluye ADMIN).
- develop: `common/enums/index.ts` (ADMIN con EVIDENCE_UPLOAD, PLAN_APPROVE, PERIOD_CLOSURE_APPROVE, PERIOD_REOPEN, TRACKING_RECORD_REVIEW, PROMOTION_*, USERS_MANAGE); `evidences.service.ts:100-125`, `closure.service.ts:42-80`.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Con un ADMIN de pruebas: crear otro ADMIN; subir, aceptar evidencia, aprobar y cerrar un plan con la misma cuenta.

### 3. Análisis

**Descripción.** Un ADMIN puede crear otro ADMIN y recorrer sola todas las etapas del ciclo de evidencias y condonación sin cuatro ojos.

**Causa raíz.** Modelo de roles con pocos actores y sin reglas de segregación.

**Condiciones de explotación.** ADMIN comprometido o malintencionado.

**Impacto técnico.** Persistencia (backdoor) y autoaprobación.

**Impacto de negocio.** Concesión de beneficios sin control cruzado.

**Controles existentes.** `assertNotSelf`, `assertAnotherActiveAdmin`, motivo obligatorio y auditoría.

**Riesgo residual.** Medio.

### 4. Remediación

**Solución recomendada.** Dos personas para roles ADMIN; impedir que el revisor de una evidencia sea quien la subió y que quien evalúa un plan sea quien lo cierra; alerta ante creación de ADMIN.

**Alternativas.** MFA reforzado y revisión periódica de ADMIN.

**Archivos/componentes afectados.** app/src/modules/users/**, evidences, condonation-plans

**Impacto de la corrección.** Más pasos operativos.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Decisión de negocio; F-010.

**Prueba de regresión.** Mismo ADMIN en dos etapas -> 403/409.

**Criterios de aceptación.** El actor de una etapa no puede completar la siguiente del mismo flujo.

---

<a id="f-014"></a>

## F-014 - Rutas nativas de better-auth (`/api/auth/*`) fuera del pipeline Nest y política de contraseña evadible

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-014                                                                                                                                                                                                |
| Título                               | Rutas nativas de better-auth (`/api/auth/*`) fuera del pipeline Nest y política de contraseña evadible                                                                                               |
| Severidad consolidada                | P3 (Baja) - main P2 / develop P3                                                                                                                                                                     |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-863, CWE-521, CWE-799, CWE-352                                                                                                                                                                   |
| OWASP / referencias                  | API8:2023, API9:2023, A05:2021; ASVS 2.1, 4.2.2                                                                                                                                                      |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | ID-005, API-002, API-003, DX-007, ID-013, API-016                                                                                                                                                    |
| Fase / tipo de remediación           | Fase 1 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- main `modules/auth/setup/mount-better-auth.ts:29` y develop `:34-38` (`server.all('/api/auth/*splat', ...)` antes del enrutador Nest); `password-recovery.controller.ts:19-23` admite que las nativas siguen disponibles.
- La complejidad solo existe en `reset-password.schema.ts` (Nest); la ruta nativa acepta 8 a 128 caracteres; el esquema Nest no limita el máximo (mensaje engañoso para >128).
- develop: `/update-user` deshabilitado; solo `/sign-in/email` pasa por `LoginThrottle`; el resto usa el limitador nativo en memoria (`better-auth.config.ts:88-92`).
- CSRF omitido para `/api/auth/*`, login, refresh y logout; defensa por Bearer, SameSite=Lax implícito, CORS y comprobación de Origin (ID-013, API-016); `urlencoded` activo en `app.setup.ts`.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Entorno autorizado: `POST /api/auth/reset-password` con una contraseña débil ('password1') y token válido de pruebas; 20 `POST /api/auth/request-password-reset`/min desde una IP.

### 3. Análisis

**Descripción.** Superficie nativa duplicada: sin throttle de Nest, sin Zod, sin auditoría, sin la política de contraseña; el CSRF de estas rutas depende de defaults de la librería.

**Causa raíz.** Se mantuvo toda la superficie de la librería para JWKS y enlaces de correo.

**Condiciones de explotación.** Acceso anónimo o con cookie de sesión.

**Impacto técnico.** Contraseñas débiles aceptadas; correo masivo de recuperación; acciones de cuenta sin rastro.

**Impacto de negocio.** Abuso del SMTP institucional y debilitamiento de credenciales.

**Controles existentes.** `disableSignUp`, campos sensibles `input:false` (test 400), update-user deshabilitado en develop, sign-in con throttle en develop.

**Riesgo residual.** Medio-bajo.

### 4. Remediación

**Solución recomendada.** Lista blanca de rutas nativas (`token`, `jwks`, `get-session` si se necesita, GET `reset-password/:token`) y 404 al resto (`disabledPaths`); imponer la política con hook `before`; `.max(128)` en el esquema Nest; fijar `SameSite`/`Secure` explícitos; eliminar `urlencoded` si no se usa y exigir `application/json`.

**Alternativas.** `customRules` + `secondaryStorage` Redis para las rutas que deban quedar.

**Archivos/componentes afectados.** app/src/modules/auth/setup/mount-better-auth.ts, config/better-auth.config.ts, password-recovery/schemas

**Impacto de la corrección.** Posible ajuste del frontend si usa alguna ruta nativa.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Confirmar con frontend qué rutas usa.

**Prueba de regresión.** e2e: rutas prohibidas -> 404; contraseña débil por ruta nativa -> 400; POST urlencoded a login -> 415.

**Criterios de aceptación.** Solo rutas de la lista blanca responden; misma política de contraseña por ambas vías.

---

<a id="f-015"></a>

## F-015 - Parámetros de sesión implícitos y laxos (7 días deslizantes, sin tope absoluto ni de sesiones)

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-015                                                                                                                                                                                                |
| Título                               | Parámetros de sesión implícitos y laxos (7 días deslizantes, sin tope absoluto ni de sesiones)                                                                                                       |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P3                                                                                                                                                                     |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Potencial                                                                                                                                                                                            |
| Estado en develop (f967dee)          | Potencial                                                                                                                                                                                            |
| CWE                                  | CWE-613, CWE-384                                                                                                                                                                                     |
| OWASP / referencias                  | ASVS 3.3                                                                                                                                                                                             |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | ID-007                                                                                                                                                                                               |
| Fase / tipo de remediación           | Fase 2 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `better-auth.config.ts:70-73` solo configura `cookieCache.enabled=false`; sin `expiresIn`, `updateAge`, `freshAge`, `advanced.cookies`, `useSecureCookies`.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Observar atributos de la cookie y expiración tras login en un entorno con `NODE_ENV=production`.

### 3. Análisis

**Descripción.** Se heredan defaults de la librería (no verificados en runtime sin node_modules): 7 días deslizantes, SameSite=Lax; `rememberMe` lo controla el cliente.

**Causa raíz.** Falta de configuración explícita.

**Condiciones de explotación.** Cookie robada o equipo compartido.

**Impacto técnico.** Sesión larga reutilizable.

**Impacto de negocio.** Mayor ventana de abuso en equipos compartidos de IES.

**Controles existentes.** La sesión se verifica en BD en cada petición; logout y desactivación la revocan.

**Riesgo residual.** Medio-bajo.

### 4. Remediación

**Solución recomendada.** Fijar `session.expiresIn` (8-12 h para ADMIN/SUPERVISOR), `updateAge`, `useSecureCookies` y atributos explícitos; tope de sesiones por usuario.

**Alternativas.** Timeout por inactividad en frontend.

**Archivos/componentes afectados.** app/src/modules/auth/config/better-auth.config.ts

**Impacto de la corrección.** Re-logins más frecuentes.

**Esfuerzo estimado.** S (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Topología same-site del frontend.

**Prueba de regresión.** Test de configuración de atributos de cookie bajo producción.

**Criterios de aceptación.** Cookie con HttpOnly, Secure y SameSite explícitos; sesión de ADMIN <= 12 h.

---

<a id="f-016"></a>

## F-016 - Eventos de autenticación sin auditoría persistente

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-016                                                                                                                                                                                                |
| Título                               | Eventos de autenticación sin auditoría persistente                                                                                                                                                   |
| Severidad consolidada                | P3 (Baja) - main P2 / develop P3                                                                                                                                                                     |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-778                                                                                                                                                                                              |
| OWASP / referencias                  | A09:2021; ASVS 7.2                                                                                                                                                                                   |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | ID-006, LG-002                                                                                                                                                                                       |
| Fase / tipo de remediación           | Fase 2 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `prisma/schema.prisma:17-26` (AuditAction sin LOGIN/LOGOUT/PASSWORD_CHANGE); `AuthController` sin `@Auditable`; solo `onPasswordReset` registra.
- develop: `LoginThrottle.failed/take` solo hace `logger.warn` con digest HMAC; sin registro de 401/403.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Login fallido y exitoso; buscar filas en `audit_logs`: no existen.

### 3. Análisis

**Descripción.** No hay rastro persistente de login ok/fallido, logout, cambio de contraseña, revocaciones ni intentos de usuarios inactivos.

**Causa raíz.** Auditoría concebida para operaciones de dominio.

**Condiciones de explotación.** Siempre.

**Impacto técnico.** No se detecta fuerza bruta ni toma de cuentas.

**Impacto de negocio.** Sin base forense ni alertas.

**Controles existentes.** Log estructurado con HMAC en develop.

**Riesgo residual.** Medio.

### 4. Remediación

**Solución recomendada.** `databaseHooks.session.create.after` y `hooks.after` de better-auth y un filtro/guard que registre 401/403 con eventos estructurados sin correo en claro.

**Alternativas.** Enviar logs estructurados a un SIEM.

**Archivos/componentes afectados.** app/src/modules/auth/config/better-auth.config.ts

**Impacto de la corrección.** Volumen de logs.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-026.

**Prueba de regresión.** e2e: N logins fallidos generan eventos `auth.login.failed`.

**Criterios de aceptación.** Login ok/fallo, logout, reset y 401/403 generan evento con requestId, IP y userId si se conoce.

---

<a id="f-017"></a>

## F-017 - Oráculo de tiempo y acoso por correo en recuperación de contraseña

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-017                                                                                                                                                                                                |
| Título                               | Oráculo de tiempo y acoso por correo en recuperación de contraseña                                                                                                                                   |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P3                                                                                                                                                                     |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Potencial                                                                                                                                                                                            |
| Estado en develop (f967dee)          | Potencial                                                                                                                                                                                            |
| CWE                                  | CWE-208, CWE-204, CWE-799                                                                                                                                                                            |
| OWASP / referencias                  | API4:2023; ASVS 2.5                                                                                                                                                                                  |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | ID-008, API-011                                                                                                                                                                                      |
| Fase / tipo de remediación           | Fase 2 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `password-recovery.service.ts:35-52`, `password-reset-notifier.ts:26-33` (`await mail.sendPasswordRecoveryEmail` dentro de la petición; el error se traga). Ver también F-065.
- Límite por IP (3/min), no por correo destino; la ruta nativa `request-password-reset` no tiene ese límite en Nest (F-014).

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Medir latencia de `forgot-password` con correo existente e inexistente en entorno de pruebas con SMTP lento simulado.

### 3. Análisis

**Descripción.** El envío SMTP se espera cuando el usuario existe; no hay límite por correo destino.

**Causa raíz.** Hook síncrono y límite solo por IP.

**Condiciones de explotación.** Atacante con varias IP.

**Impacto técnico.** Enumeración por tiempo y bombardeo de correo a una víctima.

**Impacto de negocio.** Reputación del SMTP y confidencialidad de cuentas.

**Controles existentes.** Mensaje uniforme (e2e) y 3/min por IP.

**Riesgo residual.** Bajo-medio.

### 4. Remediación

**Solución recomendada.** Limitar por correo normalizado; enviar en segundo plano y responder en tiempo constante.

**Alternativas.** Cola de correo.

**Archivos/componentes afectados.** app/src/modules/password-recovery/**

**Impacto de la corrección.** Ninguno.

**Esfuerzo estimado.** S (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-014.

**Prueba de regresión.** Prueba de latencia con SMTP simulado lento.

**Criterios de aceptación.** Más de 3 solicitudes/hora al mismo correo no generan correo; diferencia de latencia no distinguible.

---

<a id="f-018"></a>

## F-018 - El estado de la IES (INACTIVE/DRAFT) no restringe a sus operadores, estudiantes ni altas

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-018                                                                                                                                                                                                |
| Título                               | El estado de la IES (INACTIVE/DRAFT) no restringe a sus operadores, estudiantes ni altas                                                                                                             |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P3                                                                                                                                                                     |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-285, CWE-613, CWE-841                                                                                                                                                                            |
| OWASP / referencias                  | API5:2023                                                                                                                                                                                            |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | ID-009, BL-007                                                                                                                                                                                       |
| Fase / tipo de remediación           | Fase 2 - Decisión de negocio                                                                                                                                                                         |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `authenticated-user.service.ts:52-80` no consulta el estado de la IES; `users.service.ts:187-199` solo valida al asignar/activar; `ies.service.ts:108-113`.
- develop: DV-020 indica que el estado de la IES no pasa por `changing()` (persiste).

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Inactivar una IES de pruebas y verificar que su operador conserva acceso de escritura.

### 3. Análisis

**Descripción.** Desactivar una IES no corta el acceso de sus operadores/estudiantes y se pueden registrar becarios en IES DRAFT sin modelo.

**Causa raíz.** Estado de IES evaluado solo en altas de usuarios.

**Condiciones de explotación.** Convenio terminado o incidente.

**Impacto técnico.** Acceso residual.

**Impacto de negocio.** No se puede aislar una IES ante incidente.

**Controles existentes.** Ninguno específico.

**Riesgo residual.** Medio.

### 4. Remediación

**Solución recomendada.** Verificar `ies.status='ACTIVE'` en `ScopeService.assertIesAccess` para escrituras y en capa 4; revocar sesiones al desactivar e invalidar caché.

**Alternativas.** Cascada de desactivación de usuarios.

**Archivos/componentes afectados.** app/src/modules/auth/services/*, ies/ies.service.ts

**Impacto de la corrección.** Regla de negocio a confirmar.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Decisión funcional.

**Prueba de regresión.** e2e: tras `PATCH /ies/:id {status:'INACTIVE'}` el operador recibe 403 en escrituras.

**Criterios de aceptación.** Operadores de una IES inactiva no pueden escribir; sesiones revocadas.

---

<a id="f-019"></a>

## F-019 - Controles de entorno fail-open: sin `NODE_ENV=production` se activa modo desarrollo (main: cualquier otro valor; develop: valor ausente)

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-019                                                                                                                                                                                                |
| Título                               | Controles de entorno fail-open: sin `NODE_ENV=production` se activa modo desarrollo (main: cualquier otro valor; develop: valor ausente)                                                             |
| Severidad consolidada                | P3 (Baja) - main P2 / develop P3                                                                                                                                                                     |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-1188, CWE-16, CWE-636                                                                                                                                                                            |
| OWASP / referencias                  | API8:2023, A05:2021; ASVS 14.1                                                                                                                                                                       |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DO-005, API-007, ID-010, DX-008 (parte NODE_ENV/Redis opcional)                                                                                                                                      |
| Fase / tipo de remediación           | Fase 0 - Obligatoria antes de producción                                                                                                                                                             |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- main: `main.ts:18,25`, `app.setup.ts:94,133-141,148-157`, `auth.config.ts:28-31,53-56`, `better-auth.config.ts:110`, `mail.module.ts:42-46`: Swagger, openAPI, CORS localhost:*, sin HSTS, cookies sin Secure, correo en `jsonTransport`.
- develop: `config/env.schema.ts:26,37-41` valida `NODE_ENV` como enumeración (`z.enum(['development','test','production']).optional()`, línea 26): `NODE_ENV=staging` o `prod` hacen fallar el arranque, pero la variable sigue siendo opcional y solo su ausencia es fail-open (se trata como no producción); `FRONTEND_URL` y los valores públicos solo se rechazan en producción; `REDIS_*_URL` y `TRUST_PROXY_HOPS` no obligatorios en producción; `docker-compose.yml:94` default `development`.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** En main, arrancar la imagen con `NODE_ENV=staging`; en develop, arrancarla sin `NODE_ENV` (con `staging` o `prod` el arranque falla por el enum). Después consultar `/api/docs` y CORS con `Origin: http://localhost:5173`.

### 3. Análisis

**Descripción.** En main, un valor ausente o mal escrito deja Swagger, openAPI de auth y orígenes localhost con credenciales activos; Redis queda deshabilitado en silencio. En develop solo la ausencia de `NODE_ENV` produce ese efecto: un valor mal escrito hace fallar el arranque.

**Causa raíz.** Lógica `production = NODE_ENV === 'production'`.

**Condiciones de explotación.** main: despliegue sin `NODE_ENV=production` exacto; develop: despliegue sin `NODE_ENV` (`development` o `test` explícitos también activan el modo desarrollo, pero son deliberados).

**Impacto técnico.** Documentación y superficie de desarrollo expuestas; límites en memoria; enlaces de recuperación a localhost.

**Impacto de negocio.** Operación aparentemente de producción con controles degradados.

**Controles existentes.** Dockerfile fija `NODE_ENV=production`; develop valida parte del entorno.

**Riesgo residual.** Medio; estado en producción: No verificado.

### 4. Remediación

**Solución recomendada.** Invertir la lógica (ayudas de desarrollo solo con `development|test`); `NODE_ENV` obligatorio sin default; exigir en producción URL Redis (o flag consciente), TRUST_PROXY_HOPS, BETTER_AUTH_URL; aviso al arrancar si Redis está deshabilitado.

**Alternativas.** Perfil Compose de producción separado.

**Archivos/componentes afectados.** app/src/config/env.schema.ts, main.ts, app.setup.ts, docker-compose.yml

**Impacto de la corrección.** Despliegues deben declarar entorno.

**Esfuerzo estimado.** S (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-008.

**Prueba de regresión.** e2e parametrizado: main con `staging` y vacío, develop con vacío -> `/api/docs` 404, sin CORS localhost.

**Criterios de aceptación.** Arranque con `NODE_ENV` ausente falla con error claro (en develop `prod` o `staging` ya fallan por el enum).

---

<a id="f-020"></a>

## F-020 - Credenciales de ejemplo, semilla de desarrollo y valores históricos en `.env.example`

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-020                                                                                                                                                                                                |
| Título                               | Credenciales de ejemplo, semilla de desarrollo y valores históricos en `.env.example`                                                                                                                |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P3 (mitigado parcial)                                                                                                                                                  |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Potencial                                                                                                                                                                                            |
| Estado en develop (f967dee)          | Potencial                                                                                                                                                                                            |
| CWE                                  | CWE-798, CWE-1392, CWE-540                                                                                                                                                                           |
| OWASP / referencias                  | A05:2021, A07:2021                                                                                                                                                                                   |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | ID-015, DB-015, DO-013, DO-014 (parte seed/ejemplos), PV-006 (seeds ficticios, sin PII real observada)                                                                                               |
| Fase / tipo de remediación           | Fase 0 - Obligatoria antes de producción                                                                                                                                                             |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `prisma/seed.ts:76-95`: `admin@example.com` y `supervisor@example.com` con contraseña común `SEED_PASSWORD` (>=8, sin complejidad); se niega fuera de development/test (`seed.ts:13-17`).
- `docker-compose.yml:64`: `NODE_ENV` por defecto `development` y ejecución del seed.
- Historial (ramas alcanzables desde develop, commits 3dbdba2 y 52de9c6): `.env.example` con valores 'listos para usar' de BETTER_AUTH_SECRET, COOKIE_SECRET, POSTGRES_PASSWORD, REDIS_PASSWORD y DB_APP_PASSWORD con forma de frases legibles (no se reproducen aquí).
- develop: `env.schema.ts:4-20` rechaza valores públicos solo si `NODE_ENV=production`; `.gitignore` no cubre `.env.production`/`.env.staging`/`.env.test`.
- Escaneo regex del historial (295 commits, todas las ramas) sin claves AWS, tokens ghp_/xox ni claves privadas; gitleaks no ejecutado (cobertura parcial).

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Revisar `git log -p -- .env.example` y `.gitignore` (sin imprimir valores).

### 3. Análisis

**Descripción.** Un despliegue con el Compose del repositorio sin definir `NODE_ENV` crea administradores con correos predecibles; los valores de ejemplo publicados podrían reutilizarse en entornos reales.

**Causa raíz.** Defaults de conveniencia para desarrollo.

**Condiciones de explotación.** Entorno real que reutilice valores de ejemplo o arranque sin `NODE_ENV`.

**Impacto técnico.** Cuentas ADMIN conocidas o secretos reutilizados.

**Impacto de negocio.** Compromiso total del entorno afectado.

**Controles existentes.** Seed bloqueado fuera de development/test; esquema rechaza valores públicos en producción (develop).

**Riesgo residual.** Medio-bajo; si algún valor se usó en staging/producción, rotación pendiente (No verificado).

### 4. Remediación

**Solución recomendada.** Confirmar con el equipo si algún valor de ejemplo se usó fuera de desarrollo y rotar BETTER_AUTH_SECRET (invalida sesiones/JWKS), COOKIE_SECRET y credenciales de Postgres/Redis; `NODE_ENV` obligatorio (`${NODE_ENV:?}`); `.gitignore` con `.env.*` y `!.env.example`; exigir complejidad en `SEED_PASSWORD`; documentar bootstrap seguro del primer ADMIN.

**Alternativas.** Compose separado para producción.

**Archivos/componentes afectados.** docker-compose.yml, .gitignore, app/prisma/seed.ts, app/src/config/env.schema.ts

**Impacto de la corrección.** Rotación si aplica invalida sesiones.

**Esfuerzo estimado.** S (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Confirmación del equipo sobre usos reales.

**Prueba de regresión.** `seeds.integration-spec` con `NODE_ENV=production` no crea usuarios; Compose sin `NODE_ENV` falla.

**Criterios de aceptación.** Ningún valor de ejemplo acepta el arranque en producción; `.gitignore` cubre `.env.*`.

---

<a id="f-021"></a>

## F-021 - Rol de base de datos con privilegios excesivos (superusuario en main; residuos en develop)

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-021                                                                                                                                                                                                |
| Título                               | Rol de base de datos con privilegios excesivos (superusuario en main; residuos en develop)                                                                                                           |
| Severidad consolidada                | P3 (Baja) - main P2 / develop P3 (mitigado en desarrollo; producción No verificado)                                                                                                                  |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Potencial                                                                                                                                                                                            |
| CWE                                  | CWE-250, CWE-272                                                                                                                                                                                     |
| OWASP / referencias                  | A05:2021, API8:2023; ASVS 13.3                                                                                                                                                                       |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DB-001, DO-006, DX-016 (a, b)                                                                                                                                                                        |
| Fase / tipo de remediación           | Fase 0 - Obligatoria antes de producción                                                                                                                                                             |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- main: `docker-compose.yml:24-33,88-92` usa `POSTGRES_USER` (superusuario) para API, migraciones y seed; sin GRANT/REVOKE/CREATE ROLE en el repositorio.
- develop: rol `bdv_app` NOSUPERUSER/NOCREATEDB/NOCREATEROLE (`grant-app-role.ts`, `docker-compose.yml:71-80`); residuos: `grant-app-role.ts:30-44` (valores por defecto y `GRANT` por esquema; el archivo tiene 49 líneas) concede SELECT/INSERT/UPDATE/DELETE sobre todas las tablas (incluye `_prisma_migrations` y auditoría); `POSTGRES_PASSWORD` persiste en `environment` del contenedor API; `tenant-migrator` corre permanentemente con credenciales del dueño; `DB_APP_PASSWORD` con default de desarrollo.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Con una BD de pruebas: `SELECT rolsuper, rolcreaterole, rolbypassrls FROM pg_roles WHERE rolname=current_user` desde la conexión de la API.

### 3. Análisis

**Descripción.** En main cualquier fallo de la API opera como superusuario; develop introduce un rol de aplicación sin DDL pero con grants amplios y credenciales del dueño expuestas en el contenedor. La configuración real de producción no se pudo verificar.

**Causa raíz.** No se separó el rol propietario/DDL del rol de ejecución (main); grants por esquema en bloque (develop).

**Condiciones de explotación.** SQL injection, fallo de alcance o RCE en la API.

**Impacto técnico.** Lectura de todos los esquemas, manipulación de triggers y de auditoría, DDL.

**Impacto de negocio.** Pérdida de la garantía de bitácora inmutable y fuga de datos de todas las IES.

**Controles existentes.** SQL parametrizado, esquema generado por servidor, rol sin superusuario en develop.

**Riesgo residual.** Medio; Producción: No verificado.

### 4. Remediación

**Solución recomendada.** Tres roles (`bdv_owner` solo en job de migración, `bdv_app` DML mínimo, lectura de reportes); REVOKE UPDATE/DELETE/TRUNCATE sobre auditoría; no pasar credenciales del dueño al servicio API ni dejar `tenant-migrator` residente; `REVOKE CREATE ON SCHEMA public FROM PUBLIC`.

**Alternativas.** Docker secrets.

**Archivos/componentes afectados.** docker-compose.yml, app/scripts/grant-app-role.ts, app/src/database/database-pool.ts

**Impacto de la corrección.** Pruebas e2e deben correr con el rol restringido.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Acceso a configuración real de producción.

**Prueba de regresión.** Integración conectada como `bdv_app`: `ALTER TABLE ... DISABLE TRIGGER ALL`, `DROP TABLE`, `CREATE TABLE public.x` -> 42501.

**Criterios de aceptación.** Las banderas de rol son false para la conexión de la API; `has_table_privilege('bdv_app','audit_logs','UPDATE')` es false.

---

<a id="f-022"></a>

## F-022 - Aislamiento entre IES (tenants) solo en la aplicación: sin RLS ni rol por tenant

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-022                                                                                                                                                                                                |
| Título                               | Aislamiento entre IES (tenants) solo en la aplicación: sin RLS ni rol por tenant                                                                                                                     |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P3 (reducida desde P2 en la revisión independiente)                                                                                                                    |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Potencial                                                                                                                                                                                            |
| Estado en develop (f967dee)          | Potencial                                                                                                                                                                                            |
| CWE                                  | CWE-653, CWE-284                                                                                                                                                                                     |
| OWASP / referencias                  | A01:2021, API1:2023; ASVS 4.2                                                                                                                                                                        |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DB-002, DB-018, DB-019                                                                                                                                                                               |
| Fase / tipo de remediación           | Fase 3 - Arquitectónica                                                                                                                                                                              |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `database-pool.ts:24`, `tenant-prisma.service.ts:107` (un pool y un rol para todos los esquemas `ies_*`); vistas `public.v_*` con UNION ALL; filtro `WHERE ies_id` escrito a mano (`prisma-beneficiary.dao.ts:233-270`, `dashboard.service.ts:41-45`).
- Pendiente de verificar: comportamiento de `@prisma/adapter-pg` con `{schema}` y `search_path` (DB-019); poda de ramas UNION ALL con `(${iesId}::text IS NULL OR ...)` (DB-018, `EXPLAIN`).
- Severidad reducida de P2 a P3 en la revisión independiente: es una ausencia de defensa en profundidad sin ruta de explotación conocida (el propio texto exige "un DAO nuevo sin filtro"); P2 con estado Potencial era desproporcionado.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Con dos IES de prueba: ejecutar cada endpoint con un operador de IES-B sobre datos de IES-A (404 esperado); `SHOW search_path` dentro de cada cliente Prisma.

### 3. Análisis

**Descripción.** Un olvido de filtro en un DAO nuevo expondría datos de todas las IES; la protección depende de código.

**Causa raíz.** Diseño de tenant por esquema sin defensa en profundidad en la BD.

**Condiciones de explotación.** Un DAO nuevo sin filtro de alcance.

**Impacto técnico.** Fuga entre IES.

**Impacto de negocio.** Exposición de datos de beneficiarios (incluidos menores) de otras instituciones.

**Controles existentes.** ScopeService, 404 fuera de alcance, esquema leído de `public.ies`, e2e `operator-isolation` (un caso), prueba de aislamiento de esquemas.

**Riesgo residual.** Medio; cobertura de pruebas de aislamiento limitada (F-025).

### 4. Remediación

**Solución recomendada.** RLS en vistas/tablas consolidadas con `current_setting('app.scope_ies')` por transacción; rol de lectura para reportes; pruebas de contrato por endpoint (operador B contra datos de A); verificar `search_path` y planes.

**Alternativas.** Revisión obligatoria de DAOs en CODEOWNERS (F-002).

**Archivos/componentes afectados.** app/prisma/migrations, app/src/database/*, DAOs

**Impacto de la corrección.** Complejidad y rendimiento.

**Esfuerzo estimado.** L (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-021.

**Prueba de regresión.** Prueba SQL directa de la política RLS + recorrido de rutas con id ajeno.

**Criterios de aceptación.** Con `app.scope_ies='A'`, `SELECT count(*) FROM v_beneficiaries WHERE ies_id='B'` devuelve 0 sin WHERE.

---

<a id="f-023"></a>

## F-023 - Inmutabilidad de `audit_logs` dependiente del rol de BD, sin hash-chain ni copia externa ni prueba del trigger

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-023                                                                                                                                                                                                |
| Título                               | Inmutabilidad de `audit_logs` dependiente del rol de BD, sin hash-chain ni copia externa ni prueba del trigger                                                                                       |
| Severidad consolidada                | P3 (Baja) - main P2 / develop P3                                                                                                                                                                     |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Potencial                                                                                                                                                                                            |
| CWE                                  | CWE-778, CWE-693, CWE-345                                                                                                                                                                            |
| OWASP / referencias                  | A09:2021; ASVS 7.3                                                                                                                                                                                   |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DB-003, LG-006, DX-016b                                                                                                                                                                              |
| Fase / tipo de remediación           | Fase 3 - Arquitectónica                                                                                                                                                                              |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `prisma/migrations/20261210162233_audit_logs/migration.sql:39-58`: triggers `append_only` rechazan UPDATE/DELETE/TRUNCATE; el dueño puede `DISABLE TRIGGER`/`DROP`.
- No hay prueba del trigger (`grep append-only test src` solo comentarios).
- develop: rol `bdv_app` con grants amplios sobre tablas de auditoría (`grant-app-role.ts:30-44`); sin encadenado de hash ni envío a WORM/SIEM.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Como rol de la app en BD de pruebas: `DELETE FROM audit_logs` debe fallar por trigger; `ALTER TABLE ... DISABLE TRIGGER` debe fallar por permisos.

### 3. Análisis

**Descripción.** En main el dueño de la tabla (la app) puede neutralizar el trigger; en develop mejora al no ser dueño, pero faltan REVOKE y pruebas.

**Causa raíz.** Un solo rol y ausencia de capas adicionales.

**Condiciones de explotación.** Credencial de la app o administrador de plataforma.

**Impacto técnico.** Borrado de huella.

**Impacto de negocio.** La spec afirma 'solo inserción'; la garantía no es verificable.

**Controles existentes.** Trigger append-only; auditoría en misma transacción en servicios de dominio.

**Riesgo residual.** Medio-bajo.

### 4. Remediación

**Solución recomendada.** REVOKE UPDATE/DELETE/TRUNCATE sobre `audit_logs` al rol de la app; dueño distinto; prueba de integración `audit-immutability`; opcional hash-chain o réplica a almacenamiento WORM/SIEM; pgaudit ante DISABLE TRIGGER.

**Alternativas.** Replicación lógica a otra base.

**Archivos/componentes afectados.** app/prisma/migrations/_audit_logs_, app/scripts/grant-app-role.ts

**Impacto de la corrección.** Ninguno funcional.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-021.

**Prueba de regresión.** `test/audit-immutability.integration-spec.ts`: UPDATE/DELETE/TRUNCATE como app role y como owner.

**Criterios de aceptación.** Como `bdv_app`, DELETE/UPDATE/TRUNCATE/DISABLE TRIGGER fallan con 42501.

---

<a id="f-025"></a>

## F-025 - Brechas en pruebas de seguridad (interceptor de auditoría, `/audit-entries`, aislamiento, sesiones, concurrencia)

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-025                                                                                                                                                                                                |
| Título                               | Brechas en pruebas de seguridad (interceptor de auditoría, `/audit-entries`, aislamiento, sesiones, concurrencia)                                                                                    |
| Severidad consolidada                | P3 (Baja) - main P2/P3 / develop P3                                                                                                                                                                  |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-1118 (cobertura insuficiente)                                                                                                                                                                    |
| OWASP / referencias                  | A04:2021                                                                                                                                                                                             |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | QA-001, QA-002                                                                                                                                                                                       |
| Fase / tipo de remediación           | Fase 2 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- No existe `audit.interceptor.spec.ts`; ningún test llama `/audit-entries`.
- main: 399 pruebas unitarias y ~140 e2e/integración; un solo caso en `operator-isolation.e2e-spec.ts`.
- develop: 134 `*.spec.ts` y 31 e2e/integration; nuevos `login-throttle`, wellbeing, evidences, self-reports, risk-overview, reports.integration; faltan JWT alg none a nivel HTTP, sesión expirada/INACTIVE, descarga de exportes, k-anonimato, 5xx sin PII, Redis/SMTP caídos.
- Las pruebas no se ejecutaron en esta auditoría (sin node_modules/Docker).

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Revisar inventario de `test/` y `src/**/*.spec.ts`.

### 3. Análisis

**Descripción.** Los controles críticos de auditoría y de autorización por recurso no tienen pruebas de regresión suficientes.

**Causa raíz.** Cobertura enfocada en funcionalidad.

**Condiciones de explotación.** Siempre.

**Impacto técnico.** Regresiones silenciosas.

**Impacto de negocio.** Pérdida de garantías al evolucionar el código.

**Controles existentes.** Suite amplia; CI hoy no corre (F-001).

**Riesgo residual.** Medio.

### 4. Remediación

**Solución recomendada.** Añadir las pruebas propuestas en cada hallazgo (esqueletos en los informes originales): RBAC por rol, aislamiento por recurso, sesiones, bitácora fail-closed, PII, rate limit, concurrencia, resiliencia.

**Alternativas.** Priorizar F-024, F-022, aislamiento por recurso.

**Archivos/componentes afectados.** app/test/*

**Impacto de la corrección.** Tiempo de CI.

**Esfuerzo estimado.** L (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-001.

**Prueba de regresión.** Las propias pruebas.

**Criterios de aceptación.** Cada hallazgo corregido tiene al menos una prueba de regresión en CI.

---

<a id="f-026"></a>

## F-026 - Auditoría de servicios sin IP de origen, sin request id ni access log

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-026                                                                                                                                                                                                |
| Título                               | Auditoría de servicios sin IP de origen, sin request id ni access log                                                                                                                                |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P3                                                                                                                                                                     |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-778, CWE-117                                                                                                                                                                                     |
| OWASP / referencias                  | A09:2021; ASVS 7.1.3                                                                                                                                                                                 |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DB-005, LG-003, LG-004, DV-012                                                                                                                                                                       |
| Fase / tipo de remediación           | Fase 2 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `database/prisma-audit-logger.ts:18-35` INSERT sin `source_ip`; `AuditEntry` sin campo IP; solo el interceptor la guarda.
- Sin `requestId`/`x-request-id` (grep sin resultados); `user_role` resuelto por subconsulta al insertar.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Hacer `POST /beneficiaries` y consultar `audit_logs.source_ip` (nulo).

### 3. Análisis

**Descripción.** La mayoría de los hechos de negocio carecen de IP, agente y correlación con los logs.

**Causa raíz.** Falta contexto de petición en la capa de servicios.

**Condiciones de explotación.** Siempre.

**Impacto técnico.** Menor valor forense.

**Impacto de negocio.** Atribución limitada ante incidentes.

**Controles existentes.** Actor y rol derivados del servidor.

**Riesgo residual.** Medio-bajo.

### 4. Remediación

**Solución recomendada.** AsyncLocalStorage/nestjs-cls con IP, requestId y sesión hacia `AuditLogger`; middleware `X-Request-Id`; guardar `user_role` del momento; columna `request_id`.

**Alternativas.** Logger estructurado con requestId.

**Archivos/componentes afectados.** app/src/database/prisma-audit-logger.ts, common/ports/audit-logger.ts, app.setup.ts

**Impacto de la corrección.** Migración de columna.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Ninguna.

**Prueba de regresión.** Integración: filas de `audit_logs` de acciones HTTP con `source_ip` y `request_id` no nulos.

**Criterios de aceptación.** Toda fila generada por petición HTTP lleva `source_ip` y `request_id`.

---

<a id="f-027"></a>

## F-027 - Posible PII en logs de aplicación: sin filtro global de excepciones

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-027                                                                                                                                                                                                |
| Título                               | Posible PII en logs de aplicación: sin filtro global de excepciones                                                                                                                                  |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P3                                                                                                                                                                     |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Potencial                                                                                                                                                                                            |
| Estado en develop (f967dee)          | Potencial                                                                                                                                                                                            |
| CWE                                  | CWE-532                                                                                                                                                                                              |
| OWASP / referencias                  | A09:2021                                                                                                                                                                                             |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | LG-008, DP-017                                                                                                                                                                                       |
| Fase / tipo de remediación           | Fase 2 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- No hay `ExceptionFilter` global ni `APP_FILTER`; Nest imprime stack de errores 500; errores Prisma pueden incluir valores; `describeError` solo se usa en algunos catch.
- develop: `risk_jobs.last_error` persiste texto de error sin retención.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Forzar un error Prisma con un correo en un entorno de pruebas y revisar logs capturados.

### 3. Análisis

**Descripción.** Errores no controlados pueden volcar correos o documentos al log.

**Causa raíz.** Ausencia de filtro central.

**Condiciones de explotación.** Error no controlado con datos de usuario.

**Impacto técnico.** Datos personales en logs.

**Impacto de negocio.** Incumplimiento de minimización.

**Controles existentes.** `describeError` redacta correo/URL/token donde se usa.

**Riesgo residual.** Bajo-medio.

### 4. Remediación

**Solución recomendada.** ExceptionFilter global con redacción y respuesta genérica; retención/saneado de `risk_jobs.last_error`.

**Alternativas.** Redactor a nivel de logger.

**Archivos/componentes afectados.** app/src/app.setup.ts, common/utils/error-details.ts

**Impacto de la corrección.** Ninguno.

**Esfuerzo estimado.** S (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Ninguna.

**Prueba de regresión.** Error Prisma con correo: el log capturado no contiene el correo; 500 sin stack.

**Criterios de aceptación.** Ningún log ni respuesta 5xx contiene PII ni stack.

---

<a id="f-030"></a>

## F-030 - La descarga de reportes exportados (PII masiva) no se audita

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-030                                                                                                                                                                                                |
| Título                               | La descarga de reportes exportados (PII masiva) no se audita                                                                                                                                         |
| Severidad consolidada                | P3 (Baja) - main no aplicable / develop P3                                                                                                                                                           |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | No aplicable                                                                                                                                                                                         |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-778                                                                                                                                                                                              |
| OWASP / referencias                  | A09:2021                                                                                                                                                                                             |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DV-009, DP-007, DX-015 (parte alcance)                                                                                                                                                               |
| Fase / tipo de remediación           | Fase 2 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `reports.controller.ts:113-125` y `report-export-query.service.ts:40-45`: `GET :id/file` sin auditoría; solo se audita la generación (`report-export-runner.service.ts:60-72`).

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Generar y descargar un export de pruebas; buscar fila de descarga.

### 3. Análisis

**Descripción.** No se sabe quién descargó cada archivo con PII masiva ni desde qué IP.

**Causa raíz.** Auditoría solo en generación.

**Condiciones de explotación.** Descarga dentro de 24 h.

**Impacto técnico.** Sin trazabilidad de acceso.

**Impacto de negocio.** Dificulta investigar fugas.

**Controles existentes.** Propietario únicamente; TTL 24 h; `no-store`.

**Riesgo residual.** Medio-bajo.

### 4. Remediación

**Solución recomendada.** Auditar descarga (REPORT_DOWNLOAD) en la misma transacción con hash e IP; limitar descargas por export; re-validar rol/IES al descargar.

**Alternativas.** Firmar URLs con expiración.

**Archivos/componentes afectados.** app/src/modules/reports/**

**Impacto de la corrección.** Ninguno.

**Esfuerzo estimado.** S (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-026.

**Prueba de regresión.** Cada GET `/file` produce una fila de auditoría.

**Criterios de aceptación.** Cada descarga genera auditoría con usuario, export id, hash e IP.

---

<a id="f-032"></a>

## F-032 - Sin mecanismos de supresión, rectificación ni retención para datos personales

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-032                                                                                                                                                                                                |
| Título                               | Sin mecanismos de supresión, rectificación ni retención para datos personales                                                                                                                        |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P3                                                                                                                                                                     |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-359, CWE-404                                                                                                                                                                                     |
| OWASP / referencias                  | A04:2021; Ley 1581 art. 8 (No verificado)                                                                                                                                                            |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | PV-003, DP-010, DV-021, DX-017, DX-014 (parte)                                                                                                                                                       |
| Fase / tipo de remediación           | Fase 3 - Decisión de negocio                                                                                                                                                                         |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- Sin DELETE ni anonimización de beneficiario; FKs `onDelete: Restrict`; `audit_logs` inmutable con PII (F-028).
- develop: tablas nuevas (wellbeing, self_reports/answers, risk_assessments, alert_history, evidences + archivos, report_exports) sin retención; `idempotency_keys.response` con PII 24 h con purga oportunista (`prisma-import-operation.dao.ts:44-80`); `session`/`verification` sin purga; no hay endpoint de borrado de evidencias.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Buscar endpoints o jobs de borrado/anonimización: no existen.

### 3. Análisis

**Descripción.** No existe proceso para atender solicitudes de rectificación/supresión ni política de retención por tabla.

**Causa raíz.** No implementado.

**Condiciones de explotación.** Solicitud de un titular o fin de finalidad.

**Impacto técnico.** Datos retenidos indefinidamente.

**Impacto de negocio.** Incumplimiento de derechos del titular.

**Controles existentes.** Purga de exportes y claves de idempotencia a 24 h.

**Riesgo residual.** Medio.

### 4. Remediación

**Solución recomendada.** Política de retención por tabla, anonimización de beneficiario conservando integridad referencial, job de purga (idempotency_keys solo ids/contadores y obligatoria), borrado de evidencias con auditoría.

**Alternativas.** Seudonimización por tabla de referencia.

**Archivos/componentes afectados.** app/prisma, módulos beneficiaries/evidences/reports

**Impacto de la corrección.** Diseño de datos.

**Esfuerzo estimado.** L (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-031.

**Prueba de regresión.** Proceso de anonimización probado de extremo a extremo.

**Criterios de aceptación.** Anonimizar un beneficiario no deja PII en tablas ni archivos.

---

<a id="f-035"></a>

## F-035 - Minimización de PII: listados sin enmascarar, celdas pequeñas en dashboard, correos de alerta con nombre y evidencias sensibles

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-035                                                                                                                                                                                                |
| Título                               | Minimización de PII: listados sin enmascarar, celdas pequeñas en dashboard, correos de alerta con nombre y evidencias sensibles                                                                      |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P3                                                                                                                                                                     |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-359, CWE-200                                                                                                                                                                                     |
| OWASP / referencias                  | API3:2023; ASVS 8.3                                                                                                                                                                                  |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | PV-004, PV-005, DP-009, DP-013, DP-014                                                                                                                                                               |
| Fase / tipo de remediación           | Fase 2 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `beneficiary.mapper.ts:12-30` devuelve documento, correo y teléfono completos (hasta 100 por página).
- `dashboard.service.ts:46-52`: filtros combinables sin umbral k; develop devuelve `risk.byDimension` (incluye WELLBEING/LIFE_PROJECT).
- `mail.service.ts sendAlertNoticeEmail`/`alert-notice.service.ts:34-45`: nombre del estudiante y tipo de alerta por correo; evidencias legibles por SUPERVISOR vía PLAN_APPROVE sin clasificación.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Dashboard con filtros sex+cohortYear+programId que produzcan 1-2 personas.

### 3. Análisis

**Descripción.** Se expone más PII de la necesaria y es posible la reidentificación en estadísticas.

**Causa raíz.** Mappers completos y ausencia de umbrales.

**Condiciones de explotación.** Uso legítimo con filtros finos.

**Impacto técnico.** Reidentificación y exposición innecesaria.

**Impacto de negocio.** Riesgo de privacidad.

**Controles existentes.** Mappers explícitos (allowlist); estudiantes sin listado.

**Riesgo residual.** Medio-bajo.

### 4. Remediación

**Solución recomendada.** Documento enmascarado en listados; supresión de conteos < 5; mensajes de alerta genéricos sin nombre; etiqueta 'sensible' para evidencias con acceso restringido; no auditar el valor de `sex`.

**Alternativas.** Agregación previa.

**Archivos/componentes afectados.** app/src/modules/dashboard, beneficiaries mapper, notifications, mail

**Impacto de la corrección.** Menos detalle en UI.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-034.

**Prueba de regresión.** Consulta con <5 resultados suprime el conteo.

**Criterios de aceptación.** Conteos con k<5 suprimidos; correos de alerta sin nombre.

---

<a id="f-036"></a>

## F-036 - Oráculos de existencia entre IES: documento, correo y beneficiario (409/404 distintos, validación masiva)

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-036                                                                                                                                                                                                |
| Título                               | Oráculos de existencia entre IES: documento, correo y beneficiario (409/404 distintos, validación masiva)                                                                                            |
| Severidad consolidada                | P3 (Baja) - main P2/P3 / develop P3                                                                                                                                                                  |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-203, CWE-204, CWE-359                                                                                                                                                                            |
| OWASP / referencias                  | API1:2023, API3:2023; ASVS 4, 8.3                                                                                                                                                                    |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | API-009, API-010, BL-005, PV-001, DP-011                                                                                                                                                             |
| Fase / tipo de remediación           | Fase 2 - Decisión de negocio                                                                                                                                                                         |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `beneficiaries.service.ts:100-108,311-322` (main) / `129-136, 496-507` (develop): 409 `ALREADY_REGISTERED`/`EMAIL_IN_USE` según datos globales; `POST /beneficiaries/import/validate` repite el chequeo hasta 1000 filas sin escribir.
- `beneficiaries.service.ts:270-283`: `getAccessible` distingue 404 'does not exist' de 404 genérico (main; develop No verificado).

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Operador de IES-A valida un libro con documentos/correos de IES-B y distingue 409.

### 3. Análisis

**Descripción.** Un operador puede enumerar pertenencia al programa social y correos de cuentas de la plataforma.

**Causa raíz.** Unicidad global necesaria para duplicados.

**Condiciones de explotación.** Cuenta de operador.

**Impacto técnico.** Enumeración masiva.

**Impacto de negocio.** Filtración de pertenencia al programa (dato personal).

**Controles existentes.** Alcance 404 en lecturas; 1000 filas por libro.

**Riesgo residual.** Medio-bajo.

### 4. Remediación

**Solución recomendada.** Mensaje genérico sin indicar origen; límite de validaciones por usuario/día; auditar validaciones masivas; mismo orden de comprobación y cuerpo 404 para inexistente y fuera de alcance; derivar duplicados entre IES a ADMIN.

**Alternativas.** Aceptar el riesgo documentado.

**Archivos/componentes afectados.** app/src/modules/beneficiaries/**

**Impacto de la corrección.** Menos información para operadores.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Decisión de negocio.

**Prueba de regresión.** e2e entre IES: cuerpos iguales; 429 tras N validaciones.

**Criterios de aceptación.** Un operador no distingue un documento de otra IES; límite por usuario activo.

---

<a id="f-037"></a>

## F-037 - La reapertura global de un periodo no reabre las IES que ya cerraron

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-037                                                                                                                                                                                                |
| Título                               | La reapertura global de un periodo no reabre las IES que ya cerraron                                                                                                                                 |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P3                                                                                                                                                                     |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-841, CWE-691                                                                                                                                                                                     |
| OWASP / referencias                  | A04:2021                                                                                                                                                                                             |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | BL-001                                                                                                                                                                                               |
| Fase / tipo de remediación           | Fase 2 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- main `period-lifecycle.service.ts:79-110` (develop `:90-121`, `reopen`) solo cambia `academic_periods`; ningún código pone `closed=false` en `period_ies_configs`; `bdv_assert_period_not_closed` sigue bloqueando (`migrations/20261215000000_grading_rules:178-181`); sin endpoint 'reabrir IES' (`academic-periods.controller.ts:265-347`).
- develop: **Confirmado** por la revisión independiente: `reopen` (`period-lifecycle.service.ts:90-121`) solo cambia el periodo, y las rutas por IES de `academic-periods.controller.ts` (`:265-347`) son extend-deadline, close, request-closure y reject-closure; ninguna reabre `period_ies_configs`.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Cerrar una IES, reabrir el periodo y editar una ficha de esa IES en entorno de pruebas.

### 3. Análisis

**Descripción.** Tras una reapertura autorizada las IES cerradas siguen sin poder editar; el remedio es SQL manual sin auditoría.

**Causa raíz.** Falta de endpoint y de efecto en `period_ies_configs`.

**Condiciones de explotación.** Reapertura de un periodo con IES cerradas.

**Impacto técnico.** Callejón sin salida operativo y cambios manuales sin traza.

**Impacto de negocio.** Corrección de notas bloqueada.

**Controles existentes.** Reapertura solo ADMIN con motivo.

**Riesgo residual.** Medio-bajo.

### 4. Remediación

**Solución recomendada.** Endpoint `POST /academic-periods/:id/ies/:iesId/reopen` (PERIOD_REOPEN, motivo, auditoría) o restablecer `closed/closure_requested_*` en `reopen`.

**Alternativas.** Script auditado.

**Archivos/componentes afectados.** app/src/modules/academic-periods/**

**Impacto de la corrección.** Ninguno.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Ninguna (el estado en develop ya está verificado).

**Prueba de regresión.** e2e 'reopen restores per-IES closed flags'.

**Criterios de aceptación.** Tras reabrir, una ficha de la IES puede editarse y hay auditoría por IES.

---

<a id="f-038"></a>

## F-038 - Transiciones leer-luego-escribir sin bloqueo ni CAS y consistencia entre reapertura, devolución y promociones

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-038                                                                                                                                                                                                |
| Título                               | Transiciones leer-luego-escribir sin bloqueo ni CAS y consistencia entre reapertura, devolución y promociones                                                                                        |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P3                                                                                                                                                                     |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Potencial                                                                                                                                                                                            |
| Estado en develop (f967dee)          | Potencial                                                                                                                                                                                            |
| CWE                                  | CWE-362, CWE-367, CWE-841                                                                                                                                                                            |
| OWASP / referencias                  | A04:2021, API6:2023                                                                                                                                                                                  |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | BL-002, BL-012, DB-013, DV-004, DV-007, DV-017, DV-022                                                                                                                                               |
| Fase / tipo de remediación           | Fase 2 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `period-lifecycle.service.ts:117-131`, `period-ies.service.ts:87-160`, `grading-model-assignments.service.ts:128-131` y único índice `(ies_id, program_id, from_period_id)` (`migrations/20261212190000_program_data:300-302`).
- develop: `plan-access.service.ts`/`condonation-plans.service.ts:142,154` y `prisma-condonation-plan.dao.ts:164-186` (PATCH vs submit); `alert-actions.service.ts:98-120`; `risk-policy.service.ts:33-60`; `promotion-execution.service.ts:56-60,80-110` con cierre comprobado fuera de la transacción; `reopen` y `return-for-correction` no consideran promociones existentes.
- Supuesto: READ COMMITTED (no se fijó otro nivel).

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Dos peticiones simultáneas de la misma transición con `Promise.all` en entorno de pruebas.

### 3. Análisis

**Descripción.** Dobles aperturas/cierres, planes modificados tras enviarse a revisión, dos asignaciones vigentes concurrentes y promociones inconsistentes si se reabre el periodo después.

**Causa raíz.** Lecturas sin `FOR UPDATE` y escrituras sin condición de estado.

**Condiciones de explotación.** Concurrencia o secuencia reapertura-promoción.

**Impacto técnico.** Estados inconsistentes y eventos duplicados.

**Impacto de negocio.** Historial de versiones de plan distinto del aprobado; correos duplicados.

**Controles existentes.** CAS en transiciones de beneficiarios, planes y evidencias; advisory locks.

**Riesgo residual.** Medio-bajo.

### 4. Remediación

**Solución recomendada.** `UPDATE ... WHERE id AND status=$from` con comprobación de filas o `SELECT ... FOR UPDATE`; índice único parcial por (ies_id, program_id) con `to_period_id IS NULL`; bloquear `reopen`/`return-for-correction` si hay promociones o exigir motivo reforzado; versión optimista en política de riesgo.

**Alternativas.** Cola serializada por entidad.

**Archivos/componentes afectados.** academic-periods, grading-models, condonation-plans, promotions, alert-actions, risk

**Impacto de la corrección.** Posibles 409 nuevos.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Ninguna.

**Prueba de regresión.** Pruebas de concurrencia (una 200, otra 409; un solo evento y una fila de auditoría).

**Criterios de aceptación.** Dos peticiones simultáneas de la misma transición: una 200, otra 409.

---

<a id="f-039"></a>

## F-039 - Máquinas de estado e historiales sin protección en la base de datos

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-039                                                                                                                                                                                                |
| Título                               | Máquinas de estado e historiales sin protección en la base de datos                                                                                                                                  |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P3                                                                                                                                                                     |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | No verificado                                                                                                                                                                                        |
| CWE                                  | CWE-841, CWE-639                                                                                                                                                                                     |
| OWASP / referencias                  | A04:2021; ASVS 11.1                                                                                                                                                                                  |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DB-011, DB-012                                                                                                                                                                                       |
| Fase / tipo de remediación           | Fase 3 - Arquitectónica                                                                                                                                                                              |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- Sin trigger/constraint para `academic_periods.status`, `period_ies_configs.closed`, `beneficiaries.status`, `beneficiary_status_history` (editable) ni `ies_grading_models` (`to_period_id`, `version_id` reescribibles).
- `prisma/tenant/migrations/20261215000100_grading_rules/migration.sql:85-91` ignora `to_period_id` y el estado de la versión.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Con SQL directo en BD de pruebas: `UPDATE academic_periods SET status='SCHEDULED' WHERE status='CLOSED'` debería fallar y no falla.

### 3. Análisis

**Descripción.** Las reglas de transición viven solo en la aplicación.

**Causa raíz.** Defensa en profundidad no implementada.

**Condiciones de explotación.** Credencial de la app o script manual.

**Impacto técnico.** Reabrir periodos o reescribir historial sin auditoría.

**Impacto de negocio.** Integridad histórica no garantizada.

**Controles existentes.** Triggers para fichas, notas y versiones de modelos.

**Riesgo residual.** Medio-bajo.

### 4. Remediación

**Solución recomendada.** Triggers de transición y de solo inserción para `beneficiary_status_history`; trigger que valide `to_period_id` y estado PUBLISHED; CHECK `closed => closure_requested_at`.

**Alternativas.** Permisos por tabla para el rol de la app.

**Archivos/componentes afectados.** app/prisma/migrations, prisma/tenant/migrations

**Impacto de la corrección.** Migraciones por tenant.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-021.

**Prueba de regresión.** Casos en `database-rules.integration-spec.ts`.

**Criterios de aceptación.** UPDATE de CLOSED a SCHEDULED y UPDATE/DELETE del historial fallan.

---

<a id="f-040"></a>

## F-040 - La cuenta del estudiante y el plan de condonación no se atan al estado del beneficiario

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-040                                                                                                                                                                                                |
| Título                               | La cuenta del estudiante y el plan de condonación no se atan al estado del beneficiario                                                                                                              |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P3                                                                                                                                                                     |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-613, CWE-841                                                                                                                                                                                     |
| OWASP / referencias                  | API6:2023                                                                                                                                                                                            |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | BL-003, DV-005                                                                                                                                                                                       |
| Fase / tipo de remediación           | Fase 2 - Decisión de negocio                                                                                                                                                                         |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `beneficiaries.service.ts:162-200` (`updateStatus`) no toca `public."user".status`; estados terminales WITHDRAWN, BENEFIT_LOST, CONDONED (`status-transitions.ts:21-31`).
- develop: `condonation-plans.service.ts:73-110` solo rechaza CONDONED; `plan-workflow.service.ts`/`plan-executions.service.ts` no consultan `beneficiary.status`.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Retirar un beneficiario de pruebas y verificar que su estudiante puede iniciar sesión, subir evidencias y crear/ejecutar un plan.

### 3. Análisis

**Descripción.** Un estudiante retirado o que perdió el beneficio conserva acceso y puede operar el flujo de condonación; el cierre solo falla al final.

**Causa raíz.** Regla funcional no definida.

**Condiciones de explotación.** Estados finales del beneficiario.

**Impacto técnico.** Acceso residual y datos de riesgo contaminados.

**Impacto de negocio.** Beneficio otorgado por flujos de personas no elegibles.

**Controles existentes.** El cierre exige GRADUATED.

**Riesgo residual.** Medio.

### 4. Remediación

**Solución recomendada.** Definir política: desactivar cuenta y cerrar sesiones en la misma transacción al llegar a WITHDRAWN/BENEFIT_LOST; exigir estado elegible al crear/enviar plan; bloquear ejecuciones si salió del programa.

**Alternativas.** Revisión manual por ADMIN.

**Archivos/componentes afectados.** app/src/modules/beneficiaries, condonation-plans

**Impacto de la corrección.** Regla de negocio.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Decisión funcional.

**Prueba de regresión.** e2e: tras `PATCH status` a WITHDRAWN el login falla; plan para no elegible -> 409.

**Criterios de aceptación.** Cuenta desactivada y sesiones revocadas en estados terminales; plan rechazado a no elegibles.

---

<a id="f-041"></a>

## F-041 - Un operador de IES puede decidir estados terminales del beneficiario (GRADUATED, BENEFIT_LOST, WITHDRAWN) sin Secretaría

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-041                                                                                                                                                                                                |
| Título                               | Un operador de IES puede decidir estados terminales del beneficiario (GRADUATED, BENEFIT_LOST, WITHDRAWN) sin Secretaría                                                                             |
| Severidad consolidada                | P3 (Baja, decisión de negocio pendiente) - main P3 / develop P3 (reducida desde P2 en la revisión independiente)                                                                                     |
| Prioridad de remediación             | P3 (decisión de negocio pendiente)                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-285, CWE-840                                                                                                                                                                                     |
| OWASP / referencias                  | API5:2023, API6:2023                                                                                                                                                                                 |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DV-002, BL-006, BL-008                                                                                                                                                                               |
| Fase / tipo de remediación           | Fase 2 - Decisión de negocio                                                                                                                                                                         |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `beneficiaries.service.ts:242, 608-624` (`assertStatusTransition` solo restringe a SUPERVISOR y a la reversión); `rules/status-transitions.ts:21-23`; `update-beneficiary-status.schema.ts:5-11` (`reason` mín. 1 carácter; `effectiveDate` libre).
- develop: PATCH `:id/status` con STUDENTS_MANAGE o BENEFIT_REVERSE; GRADUATED es precondición del cierre de condonación (`ClosureDao.issue`).
- Revisión independiente: el comportamiento está confirmado, pero `specs/features/beneficiaries/spec.md:19` define las transiciones válidas sin decir quién las ejecuta y el propio hallazgo marca la regla como "por confirmar"; mientras no se confirme no es un defecto probado. Control compensatorio: ADMIN evalúa y certifica el cierre de la condonación. Pasa a P3 / decisión pendiente y sale de la Fase 0; si el titular del producto confirma que la regla debe ser restrictiva, vuelve a P2.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Como operador de pruebas, pasar un beneficiario ACTIVE a GRADUATED y luego iniciar un plan de condonación.

### 3. Análisis

**Descripción.** La IES (parte interesada) puede saltarse la promoción y los controles de Secretaría y habilitar la ruta de condonación o quitar el beneficio con motivo de un carácter y fecha retroactiva.

**Causa raíz.** Permiso genérico STUDENTS_MANAGE sin segregación por transición; regla funcional por confirmar.

**Condiciones de explotación.** Cuenta de operador.

**Impacto técnico.** Transiciones terminales unilaterales.

**Impacto de negocio.** Acceso indebido al beneficio de condonación o pérdida injusta del beneficio.

**Controles existentes.** CAS por estado previo, auditoría con motivo, reversión solo ADMIN/SUPERVISOR (develop).

**Riesgo residual.** Medio-alto.

### 4. Remediación

**Solución recomendada.** Restringir ACTIVE->GRADUATED a la ruta de promoción o a ADMIN; exigir aprobación de ADMIN/SUPERVISOR para BENEFIT_LOST y WITHDRAWN; motivo mínimo 5 caracteres y límites de `effectiveDate`.

**Alternativas.** Flujo solicitud/aprobación.

**Archivos/componentes afectados.** app/src/modules/beneficiaries/**

**Impacto de la corrección.** Más pasos para operadores.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Decisión de negocio.

**Prueba de regresión.** Tabla de pruebas rol x transición (4 roles x 7 estados).

**Criterios de aceptación.** IES_OPERATOR recibe 403 al pedir GRADUATED o BENEFIT_LOST por el endpoint; la promoción sigue graduando.

---

<a id="f-043"></a>

## F-043 - Segregación de funciones débil en promociones, alertas de riesgo y correcciones de bienestar

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-043                                                                                                                                                                                                |
| Título                               | Segregación de funciones débil en promociones, alertas de riesgo y correcciones de bienestar                                                                                                         |
| Severidad consolidada                | P3 (Baja) - main P3 (prospectivo) / develop P3                                                                                                                                                       |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Potencial                                                                                                                                                                                            |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-269, CWE-285, CWE-345                                                                                                                                                                            |
| OWASP / referencias                  | API5:2023, API6:2023                                                                                                                                                                                 |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DV-006, DV-011, DV-013, BL-011                                                                                                                                                                       |
| Fase / tipo de remediación           | Fase 2 - Decisión de negocio                                                                                                                                                                         |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `promotions.controller.ts:95-97,175-176,344-346` (PROMOTION_RUN evalúa, ajusta y ejecuta); `promotion-evaluations.service.ts:100-170`.
- `risk-overview.controller.ts:106-108`, `risk-overview.service.ts:48-75`, `prisma-risk.dao.ts:88-130,350` (cierre humano suprime re-emisión; cadenas mágicas de motivo 'Overall risk decreased.').
- `wellbeing.service.ts:296-309,352-366`: corrección sin motivo obligatorio y sin historial de notas.
- main: `promotions_exception_check` no impide aprobador = registrante (`grading_rules:31-33`).

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Como operador de pruebas, ajustar clasificación y ejecutar promoción; cerrar una alerta HIGH con el motivo de sistema.

### 3. Análisis

**Descripción.** La IES, parte interesada, decide ajustes de promoción, cierra alertas de riesgo alto y corrige bienestar sin segunda firma.

**Causa raíz.** Permisos amplios por rol de IES.

**Condiciones de explotación.** Cuenta de operador.

**Impacto técnico.** Manipulación de indicadores y alertas.

**Impacto de negocio.** Estudiantes en riesgo sin atención; decisiones de avance sin control.

**Controles existentes.** Excepción de promoción exige ADMIN; todo auditado.

**Riesgo residual.** Medio.

### 4. Remediación

**Solución recomendada.** Cambios de clasificación y cierre de alertas HIGH sujetos a aprobación ADMIN/SUPERVISOR; columna `closed_by_system` en vez de cadenas mágicas; motivo obligatorio e historial append-only en bienestar; CHECK `approved_by_id <> registered_by_id`.

**Alternativas.** Alerta a Secretaría en cada cierre.

**Archivos/componentes afectados.** promotions, risk, wellbeing, alert-actions

**Impacto de la corrección.** Pasos adicionales.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Decisión de negocio.

**Prueba de regresión.** Cierre con motivo exacto de sistema; ajuste manual queda PENDING.

**Criterios de aceptación.** El operador no cierra directamente una alerta HIGH; correcciones de bienestar exigen motivo.

---

<a id="f-044"></a>

## F-044 - Importación masiva: abuso funcional (correos de invitación y cuentas), sin cuotas ni registro de lote

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-044                                                                                                                                                                                                |
| Título                               | Importación masiva: abuso funcional (correos de invitación y cuentas), sin cuotas ni registro de lote                                                                                                |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P3                                                                                                                                                                     |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-770, CWE-799                                                                                                                                                                                     |
| OWASP / referencias                  | API4:2023, API6:2023                                                                                                                                                                                 |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | API-012, BL-010                                                                                                                                                                                      |
| Fase / tipo de remediación           | Fase 2 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- main: `beneficiary-import.service.ts:57-61` y `beneficiaries.service.ts:93-96`: hasta 1000 filas por petición, una transacción por fila y `void this.invitation.send(...)` a correos puestos por el operador; sin cuota diaria ni registro del lote. develop: bucle por fila en `beneficiary-import.service.ts:69-84`, invitaciones en una cola de 2 simultáneas (`beneficiaries.service.ts:76,510-530`, lo que acota la ráfaga pero no el total) y tope de 1000 filas documentado en `beneficiary-import.controller.ts:191`.
- develop: añade `Idempotency-Key` opcional (F-032) y semáforo de 8 subidas (F-048).

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** En entorno de pruebas con SMTP simulado, importar 1000 filas y contar correos emitidos.

### 3. Análisis

**Descripción.** Un operador o cuenta comprometida puede emitir miles de invitaciones a terceros desde el dominio institucional y crear cuentas masivamente.

**Causa raíz.** Solo límite global de 100 req/s.

**Condiciones de explotación.** Cuenta de operador.

**Impacto técnico.** Spam y carga sobre SMTP/PostgreSQL.

**Impacto de negocio.** Reputación del dominio.

**Controles existentes.** XLSX endurecido; unicidad por documento.

**Riesgo residual.** Medio-bajo.

### 4. Remediación

**Solución recomendada.** Cuota diaria de filas/correos por IES y usuario, cola con reintentos, registro del lote (hash, usuario, conteos) en auditoría, `Idempotency-Key` obligatoria y tope de importaciones concurrentes.

**Alternativas.** Aprobación previa del lote.

**Archivos/componentes afectados.** app/src/modules/beneficiaries/**

**Impacto de la corrección.** Límites operativos.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Ninguna.

**Prueba de regresión.** e2e: 1001 filas/día -> 429; dos importaciones simultáneas -> 429/409.

**Criterios de aceptación.** Cuotas aplicadas y entrada de auditoría por lote.

---

<a id="f-045"></a>

## F-045 - Exportes de reportes sin tope de filas ni de memoria; archivo almacenado en la BD

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-045                                                                                                                                                                                                |
| Título                               | Exportes de reportes sin tope de filas ni de memoria; archivo almacenado en la BD                                                                                                                    |
| Severidad consolidada                | P3 (Baja) - main no aplicable / develop P3                                                                                                                                                           |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | No aplicable                                                                                                                                                                                         |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-770, CWE-400, CWE-639                                                                                                                                                                            |
| OWASP / referencias                  | API4:2023                                                                                                                                                                                            |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DV-008, DX-015                                                                                                                                                                                       |
| Fase / tipo de remediación           | Fase 2 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `reports/services/report-export-runner.service.ts:46-57` acumula el libro en memoria y `markReady` guarda `bytea`; `config/report-exports.ts` sin tope de filas; `prisma-report-export.dao.ts:33-34` (`ownedBy`) compara `owner_id`, `owner_role` y `filters->>'iesId'` en cada lectura y descarga (`report-export-query.service.ts:33-45`): la revalidación de rol e IES al descargar SÍ existe.
- `self-reports` sí tiene tope de 10 000 filas. XLSX con `inlineStr` y prefijo `'` (inyección de fórmulas mitigada).
- **Falso positivo parcial (revisión independiente).** La versión anterior de este hallazgo afirmaba que un operador que cambia de IES conservaba durante 24 h acceso al archivo anterior y citaba las líneas 89-94 de `report-export-query.service.ts` (el archivo tiene 46 líneas). Es falso en develop: `ownedBy` exige propietario, rol e IES en cada lectura y descarga. Se retira esa afirmación; permanece vigente la parte "sin tope de filas ni de memoria".

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Export global sin filtros con datos sintéticos grandes en entorno aislado con heap limitado.

### 3. Análisis

**Descripción.** Un usuario con EXPORT puede agotar memoria del worker (en cada réplica) o inflar `report_exports`.

**Causa raíz.** Sin límites de volumen y revalidación.

**Condiciones de explotación.** ADMIN/SUPERVISOR sin filtros.

**Impacto técnico.** DoS de memoria.

**Impacto de negocio.** Indisponibilidad en horas pico.

**Controles existentes.** Un export activo por usuario; cursor por lotes; TTL 24 h; propietario, rol e IES revalidados en cada lectura y descarga.

**Riesgo residual.** Medio-bajo.

### 4. Remediación

**Solución recomendada.** Tope de filas y bytes, escritura en streaming/almacenamiento, filtro mínimo obligatorio para roles globales (la revalidación de rol/IES al descargar ya existe).

**Alternativas.** Mover archivos a almacenamiento de objetos.

**Archivos/componentes afectados.** app/src/modules/reports/**

**Impacto de la corrección.** Exportes grandes deben filtrarse.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-030.

**Prueba de regresión.** Carga con N filas sintéticas y límite de heap.

**Criterios de aceptación.** Export sobre el tope falla con 413/422 sin consumir memoria apreciable.

**Nota de estado (22/12/2026, rama improve-v2).** Ya existe el tope de filas (`REPORT_MAX_ROWS`, 100 000) y el archivo dejó de guardarse como `bytea`: se escribe en el volumen privado `report_data` y se borra al entregarlo o a las 24 h (migración `20261222130000_report_files_volume`). Sigue pendiente el libro en streaming (el XLSX se arma entero en memoria antes de escribirlo). La revalidación de dueño, rol e IES y la auditoría `REPORT_DOWNLOAD` (F-030) se mantienen.

---

<a id="f-047"></a>

## F-047 - Sin antimalware ni desarme de contenido; imágenes validadas solo por firma

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-047                                                                                                                                                                                                |
| Título                               | Sin antimalware ni desarme de contenido; imágenes validadas solo por firma                                                                                                                           |
| Severidad consolidada                | P3 (Baja) - main no aplicable / develop P3                                                                                                                                                           |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | No aplicable                                                                                                                                                                                         |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-434, CWE-646                                                                                                                                                                                     |
| OWASP / referencias                  | A08:2021                                                                                                                                                                                             |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DX-003                                                                                                                                                                                               |
| Fase / tipo de remediación           | Fase 1 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- Commit 83cf1be 'remove the ClamAV malware scan'; `config/file-storage.ts:19` (comentario del bloque `:17-21`; el archivo tiene 25 líneas) aún dice 'checked and scanned' (comentario obsoleto); `evidence-file.ts:27-31,59,66`: PNG/JPEG solo comprueban cabecera (polyglots, HTML anexado, EXIF con GPS se almacenan y sirven).

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Subir una imagen de prueba con datos anexados tras la cabecera y comprobar que se almacena intacta.

### 3. Análisis

**Descripción.** Archivos maliciosos o con metadatos personales llegan a los revisores sin cuarentena.

**Causa raíz.** Escaneo retirado.

**Condiciones de explotación.** Cuenta con EVIDENCE_UPLOAD.

**Impacto técnico.** Contenido no confiable servido a revisores.

**Impacto de negocio.** Fuga de metadatos (GPS) y malware.

**Controles existentes.** Content-Type fijado por extensión, nosniff, attachment, CSP sandbox, hash SHA-256 verificado.

**Riesgo residual.** Medio.

### 4. Remediación

**Solución recomendada.** Reintroducir escaneo (ClamAV/servicio) o documentar aceptación de riesgo; reencodificar imágenes y quitar EXIF; estado QUARANTINE hasta escanear; corregir el comentario.

**Alternativas.** Solo aceptar tipos reencodificados.

**Archivos/componentes afectados.** app/src/modules/evidences/**, config/file-storage.ts

**Impacto de la corrección.** Servicio adicional.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Ninguna.

**Prueba de regresión.** EICAR rechazado; imagen con payload anexado normalizada.

**Criterios de aceptación.** Malware de prueba rechazado; imágenes sin EXIF.

---

<a id="f-049"></a>

## F-049 - `/health/ready` público, sin throttle y con consulta a PostgreSQL en cada llamada

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-049                                                                                                                                                                                                |
| Título                               | `/health/ready` público, sin throttle y con consulta a PostgreSQL en cada llamada                                                                                                                    |
| Severidad consolidada                | P3 (Baja) - main no aplicable / develop P3                                                                                                                                                           |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | No aplicable                                                                                                                                                                                         |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-400, CWE-200                                                                                                                                                                                     |
| OWASP / referencias                  | API4:2023                                                                                                                                                                                            |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DX-006 (y LG-010 resuelto)                                                                                                                                                                           |
| Fase / tipo de remediación           | Fase 2 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `health.controller.ts:17` (`@SkipThrottle()` a nivel de clase), `:23` y `:37` (`@Public()`), `health.service.ts:26` (`SELECT 1`), respuesta con estado de ambas instancias Redis; pool máximo 10.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Ráfagas anónimas contra `/health/ready` en entorno de pruebas y observar el pool.

### 3. Análisis

**Descripción.** Un anónimo puede ocupar el pool y degradar la API; se divulga el estado de la infraestructura.

**Causa raíz.** Exención de throttle de clase.

**Condiciones de explotación.** Acceso anónimo.

**Impacto técnico.** Degradación del pool.

**Impacto de negocio.** Indisponibilidad.

**Controles existentes.** Respuesta 503 genérica.

**Riesgo residual.** Medio-bajo.

### 4. Remediación

**Solución recomendada.** Throttle propio por IP o restricción por red/cabecera interna; caché de 2-5 s; detalle de Redis solo internamente.

**Alternativas.** Exponer readiness solo en red interna.

**Archivos/componentes afectados.** app/src/modules/health/**

**Impacto de la corrección.** Ninguno.

**Esfuerzo estimado.** S (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Ninguna.

**Prueba de regresión.** 1000 llamadas/s no suben el uso del pool.

**Criterios de aceptación.** Throttle activo y detalle oculto a clientes externos.

---

<a id="f-050"></a>

## F-050 - Evidencias: carpeta por número de documento (PII en la ruta), fallos con documentos no alfanuméricos, subida sin comprobar periodo/registro, sin borrado

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-050                                                                                                                                                                                                |
| Título                               | Evidencias: carpeta por número de documento (PII en la ruta), fallos con documentos no alfanuméricos, subida sin comprobar periodo/registro, sin borrado                                             |
| Severidad consolidada                | P3 (Baja) - main no aplicable / develop P3                                                                                                                                                           |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | No aplicable                                                                                                                                                                                         |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-359, CWE-73, CWE-404, CWE-841                                                                                                                                                                    |
| OWASP / referencias                  | A04:2021                                                                                                                                                                                             |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DX-014, DV-018, DV-019                                                                                                                                                                               |
| Fase / tipo de remediación           | Fase 2 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `evidences.service.ts:84,320-322` y `local-file-storage.ts:23,116-121`: `subfolder = documentNumber` (caracteres no seguros -> `-`); un documento que empieza por `-`/`_` o letra no ASCII produce 500; `12.345`, `12-345` y `12 345` comparten carpeta; `ies-storage-folder.ts` usa el NIT de la IES.
- `prisma-evidence.dao.ts:64-136`: no se mira periodo cerrado ni `tracking_record.status` (el plan sí se bloquea por estado).
- `readVerified` carga hasta 10 MiB en memoria; descargas limitadas solo por 60 req/min.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Subir con documento `_123` y `ñ12` en entorno de pruebas; subir evidencia sobre un periodo cerrado.

### 3. Análisis

**Descripción.** Datos personales en rutas y backups, fusión de carpetas, fallos de disponibilidad y evidencias añadidas a registros cerrados.

**Causa raíz.** Carpeta derivada de dato personal; comprobaciones incompletas.

**Condiciones de explotación.** Documentos con caracteres no previstos.

**Impacto técnico.** Confusión operativa y errores 500.

**Impacto de negocio.** Dificulta supresión de datos.

**Controles existentes.** Ruta confinada (`resolve`+`relative`), `O_NOFOLLOW`, modos 0600/0700, nombre UUID, SHA-256, sin URLs firmadas.

**Riesgo residual.** Medio-bajo.

### 4. Remediación

**Solución recomendada.** Carpeta por `beneficiaryId` (UUID); reutilizar `assertWritableForIes` y estado editable; tope de concurrencia de descargas o streaming con verificación de hash; proceso de borrado y retención con auditoría.

**Alternativas.** Almacenamiento por objeto.

**Archivos/componentes afectados.** app/src/modules/evidences/**, storage/**

**Impacto de la corrección.** Migración de rutas existentes.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-032.

**Prueba de regresión.** Subida con `_123` y `ñ12`; subida sobre periodo cerrado -> 409.

**Criterios de aceptación.** Ninguna ruta contiene datos personales; evidencias sobre periodos cerrados rechazadas.

---

<a id="f-051"></a>

## F-051 - Redis como frontera de confianza: contexto de autenticación sin firmar, `v8.deserialize`, una sola credencial y sin TLS

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-051                                                                                                                                                                                                |
| Título                               | Redis como frontera de confianza: contexto de autenticación sin firmar, `v8.deserialize`, una sola credencial y sin TLS                                                                              |
| Severidad consolidada                | P3 (Baja) - main no aplicable / develop P3                                                                                                                                                           |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | No aplicable                                                                                                                                                                                         |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-345, CWE-502, CWE-319, CWE-770                                                                                                                                                                   |
| OWASP / referencias                  | A08:2021, API4:2023                                                                                                                                                                                  |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DX-010, DX-011                                                                                                                                                                                       |
| Fase / tipo de remediación           | Fase 3 - Arquitectónica                                                                                                                                                                              |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `redis-auth-context-cache.ts:78-79` (JSON con rol/permisos/scope aceptado sin HMAC), `redis-read-cache.ts:35,66` (`node:v8.deserialize`), `docker-compose.yml:195,210,104-105` (mismo usuario y contraseña para caché y seguridad, contraseña en argv y URL), `redis://` sin TLS; ACL `+@all -@dangerous`.
- `redis-security` con `noeviction` 128 MB; claves por IP y correo arbitrario (IPv6 sin agrupar); alertas por memoria prometidas en el plan no implementadas.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Con acceso de escritura a Redis en entorno de pruebas, modificar la clave `auth:context:<userId>:<sessionId>`.

### 3. Análisis

**Descripción.** Quien escriba en Redis puede forjar el contexto de un usuario (escalada) o inyectar bytes V8; llenar la instancia degrada el login a PostgreSQL y el límite general a memoria.

**Causa raíz.** Diseño de caché confiable y sin segmentación.

**Condiciones de explotación.** Compromiso de otro contenedor de la red `backend`, SSRF a Redis o backup AOF expuesto.

**Impacto técnico.** Escalada a ADMIN para un par usuario/sesión conocido; DoS.

**Impacto de negocio.** Toma de privilegios y degradación.

**Controles existentes.** Dos instancias, ACL, sin puerto publicado, timeouts, circuito, fallback a PostgreSQL fail-closed.

**Riesgo residual.** Medio-bajo mientras Redis no sea alcanzable.

### 4. Remediación

**Solución recomendada.** HMAC del contexto con clave distinta (o no cachear permisos); JSON en lugar de V8; usuarios ACL distintos y mínimo privilegio; TLS si Redis sale del host; no pasar la contraseña por argv; agrupar IPv6 por /64, maxmemory mayor con alerta al 70 %.

**Alternativas.** Recalcular permisos desde el rol sin caché.

**Archivos/componentes afectados.** app/src/database/redis/**, docker-compose.yml

**Impacto de la corrección.** Latencia ligeramente mayor.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Ninguna.

**Prueba de regresión.** Entrada manipulada en Redis se rechaza; `ACL LIST` muestra comandos acotados; simulación de 1e6 IPv6.

**Criterios de aceptación.** Entradas manipuladas rechazadas y alerta de memoria configurada.

---

<a id="f-053"></a>

## F-053 - Límites de tasa en memoria o dependientes de Redis opcional; `login_attempts` sin purga

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-053                                                                                                                                                                                                |
| Título                               | Límites de tasa en memoria o dependientes de Redis opcional; `login_attempts` sin purga                                                                                                              |
| Severidad consolidada                | P3 (Baja) - main P2 / develop P3                                                                                                                                                                     |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-770, CWE-799, CWE-400                                                                                                                                                                            |
| OWASP / referencias                  | API4:2023; ASVS 2.2, 11                                                                                                                                                                              |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DO-007, API-006, API-017 (Redis), DX-012, DX-008 (Redis opcional)                                                                                                                                    |
| Fase / tipo de remediación           | Fase 2 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- main: `config/throttle.ts:11` (almacén en memoria), sin cliente Redis en `src` ni en `package.json`, aunque Compose y README lo presentan; `app/package.json` con `@fastify/static` sin uso.
- develop: Redis implementado (dos instancias, Lua atómico) pero opcional en silencio (`redis.module.ts:32-33,60-63`); fallo del límite general = memoria por proceso (fail-open); `postgres-attempt-limiter.ts:20` no purga claves que no se repiten (`20261221200000_redis_fallbacks`).

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Reiniciar la API y comprobar que los contadores se pierden (main); simular caída de Redis y contar filas en `login_attempts`.

### 3. Análisis

**Descripción.** Los límites pueden degradarse a memoria por proceso y la tabla de respaldo crece sin límite durante cortes de Redis.

**Causa raíz.** Fallback sin barrido ni obligatoriedad en producción.

**Condiciones de explotación.** Redis ausente o caído; réplicas múltiples.

**Impacto técnico.** Límites inefectivos entre réplicas; crecimiento ilimitado de tabla.

**Impacto de negocio.** Resiliencia degradada.

**Controles existentes.** Respaldo PostgreSQL fail-closed para login.

**Riesgo residual.** Medio-bajo.

### 4. Remediación

**Solución recomendada.** Barrido periódico (`DELETE ... WHERE at < now() - interval '15 minutes'`) e índice por `at`; exigir URL Redis en producción o flag explícito; retirar Redis/`@fastify/static` si no se usan (main).

**Alternativas.** Particionado por tiempo.

**Archivos/componentes afectados.** app/src/database/redis/**, config/throttle.ts, migración redis_fallbacks, app/package.json

**Impacto de la corrección.** Ninguno.

**Esfuerzo estimado.** S (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-019.

**Prueba de regresión.** Tras 20 min no quedan filas en `login_attempts`; contador persiste tras reinicio.

**Criterios de aceptación.** Contador compartido entre réplicas y sin filas obsoletas.

---

<a id="f-054"></a>

## F-054 - Dockerfile y Compose sin endurecimiento de producción (digests, HEALTHCHECK, target dev como root, servicios con credenciales de dueño)

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-054                                                                                                                                                                                                |
| Título                               | Dockerfile y Compose sin endurecimiento de producción (digests, HEALTHCHECK, target dev como root, servicios con credenciales de dueño)                                                              |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P3                                                                                                                                                                     |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-1357, CWE-250                                                                                                                                                                                    |
| OWASP / referencias                  | CIS Docker 4.x, 5.x; Scorecard Pinned-Dependencies                                                                                                                                                   |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DO-010, DO-014, DX-016 (c, d)                                                                                                                                                                        |
| Fase / tipo de remediación           | Fase 3 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `app/Dockerfile`: `node:22-alpine` y `postgres/redis` por tag sin digest; target `dev` sin `USER` (root) y es el usado por compose; sin `HEALTHCHECK`; `npm ci --omit=dev` instala `prisma` y `mysql2` en runtime; `RUN apk upgrade` (builds no reproducibles).
- `docker-compose.yml`: sin `read_only`/`cap_drop`/`no-new-privileges`; secretos en variables de entorno (visibles con `docker inspect`); comando de arranque con migraciones, seed y `start:dev`; develop: API en 127.0.0.1 y Redis sin puerto (mejora).

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** `docker inspect` del contenedor API en entorno local.

### 3. Análisis

**Descripción.** No existe configuración de despliegue de producción en el repositorio; el Dokploy/Traefik real no se verificó.

**Causa raíz.** Compose pensado para desarrollo.

**Condiciones de explotación.** Uso del Compose en producción.

**Impacto técnico.** Superficie ampliada y no reproducibilidad.

**Impacto de negocio.** Riesgo operativo.

**Controles existentes.** Imagen runtime multi-stage, `USER node`, sin gestor de paquetes, `.dockerignore`.

**Riesgo residual.** Medio-bajo; Producción: No verificado.

### 4. Remediación

**Solución recomendada.** Perfil/compose de producción separado con Docker secrets; fijar digests; `HEALTHCHECK` a `/health`; `USER node` también en dev; `read_only`, `cap_drop: [ALL]`, `no-new-privileges`; evitar prisma/mysql2 en runtime o documentar.

**Alternativas.** Despliegue gestionado por plataforma con hardening propio.

**Archivos/componentes afectados.** app/Dockerfile, docker-compose.yml

**Impacto de la corrección.** Ajustes de despliegue.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Datos de Dokploy.

**Prueba de regresión.** Trivy image sin HIGH/CRITICAL tras exclusiones documentadas.

**Criterios de aceptación.** `docker inspect` muestra Healthcheck y sin credenciales del dueño.

---

<a id="f-055"></a>

## F-055 - Sin TLS verificado hacia PostgreSQL y sin política de respaldo, retención ni recuperación

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-055                                                                                                                                                                                                |
| Título                               | Sin TLS verificado hacia PostgreSQL y sin política de respaldo, retención ni recuperación                                                                                                            |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P3                                                                                                                                                                     |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | No verificado                                                                                                                                                                                        |
| Estado en develop (f967dee)          | No verificado                                                                                                                                                                                        |
| CWE                                  | CWE-319, CWE-693                                                                                                                                                                                     |
| OWASP / referencias                  | A02:2021; ASVS 9.1, 13.2                                                                                                                                                                             |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DB-009, DB-014                                                                                                                                                                                       |
| Fase / tipo de remediación           | Fase 0 - Obligatoria antes de producción                                                                                                                                                             |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `docker-compose.yml:24-31` URL sin `sslmode`; `database-pool.ts:28-32` solo `connectionString`; sin `ssl` ni validación de `sslmode`; sin `pg_dump`, WAL archiving, PITR, plan de DR ni retención de `audit_logs` en `docs/`, `specs/` ni `.github/workflows/`.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** `SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()` en el entorno real; revisar jobs de backup.

### 3. Análisis

**Descripción.** Si la BD está en otro host, credenciales y datos viajan sin cifrar; no consta recuperación ante desastres.

**Causa raíz.** No definido en el repositorio.

**Condiciones de explotación.** BD en red no confiable.

**Impacto técnico.** Interceptación de tráfico; pérdida de datos irrecuperable.

**Impacto de negocio.** Continuidad del servicio.

**Controles existentes.** Red interna en Compose local.

**Riesgo residual.** No verificado; se asume medio.

### 4. Remediación

**Solución recomendada.** `sslmode=verify-full` fuera de desarrollo (fallar al arrancar si falta); backups cifrados con PITR y restauración probada; RPO/RTO documentados; retención de bitácora.

**Alternativas.** BD gestionada con TLS y backups nativos.

**Archivos/componentes afectados.** app/src/database/database-pool.ts, infraestructura

**Impacto de la corrección.** Certificados.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Datos de infraestructura.

**Prueba de regresión.** Con `NODE_ENV=production` y URL sin `sslmode=verify-full` la app no arranca.

**Criterios de aceptación.** `pg_stat_ssl` ssl=t y restauración trimestral probada.

---

<a id="f-056"></a>

## F-056 - Robustez de BD: conexiones anidadas en transacciones, vistas eliminadas durante migraciones, restricciones NOT VALID y marcas de tiempo

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-056                                                                                                                                                                                                |
| Título                               | Robustez de BD: conexiones anidadas en transacciones, vistas eliminadas durante migraciones, restricciones NOT VALID y marcas de tiempo                                                              |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P3                                                                                                                                                                     |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Potencial                                                                                                                                                                                            |
| Estado en develop (f967dee)          | No verificado                                                                                                                                                                                        |
| CWE                                  | CWE-400, CWE-833, CWE-362, CWE-755                                                                                                                                                                   |
| OWASP / referencias                  | API4:2023; ASVS 11.1                                                                                                                                                                                 |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DB-007, DB-008, DB-010, DB-016, DB-017                                                                                                                                                               |
| Fase / tipo de remediación           | Fase 3 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `prisma-tenant-transaction-runner.ts:21`, `tenant-prisma.service.ts:78`, `prisma-beneficiary.dao.ts:215`: segunda conexión dentro de una transacción (pool 10, espera 5 s) con >= 10 PATCH concurrentes.
- `scripts/migrate-tenants.ts:54,120-135`: vistas eliminadas fuera de transacción; `findAll` responde 200 con lista vacía (`prisma-beneficiary.dao.ts:109-111`).
- 42 restricciones `NOT VALID` sin validar; `audit_logs.created_at` sin zona horaria con dos orígenes de valor; `buildIesSchemaName` con 24 bits y colisión reportada como conflicto de NIT.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** 30 `updateStatus` concurrentes con `DB_POOL_MAX=10`; `GET /beneficiaries` durante una migración de tenant (entorno de pruebas).

### 3. Análisis

**Descripción.** Agotamiento del pool, respuestas engañosas durante despliegues e integridad no validada.

**Causa raíz.** Diseño de transacciones y migraciones.

**Condiciones de explotación.** Concurrencia o despliegues.

**Impacto técnico.** 5xx para todos los usuarios, listas vacías.

**Impacto de negocio.** Interrupciones percibidas.

**Controles existentes.** Pool acotado con `statement_timeout`.

**Riesgo residual.** Medio-bajo; develop No verificado.

### 4. Remediación

**Solución recomendada.** Resolver el IES antes de abrir la transacción; DROP+migración+refresh en una transacción o vistas estables, y 503 en lugar de lista vacía; migración de validación de constraints; `timestamptz` y TimeZone=UTC; reintento con nuevo sufijo de esquema.

**Alternativas.** Aumentar pool temporalmente.

**Archivos/componentes afectados.** app/src/database/**, scripts/migrate-tenants.ts

**Impacto de la corrección.** Migraciones.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Ninguna.

**Prueba de regresión.** 50 PATCH concurrentes sin timeouts; `GET /beneficiaries` 503 durante migración.

**Criterios de aceptación.** Sin timeouts de pool y `NOT VALID` = 0 tras el despliegue.

---

<a id="f-058"></a>

## F-058 - `website` de datos de contacto de la IES acepta cualquier esquema de URL

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-058                                                                                                                                                                                                |
| Título                               | `website` de datos de contacto de la IES acepta cualquier esquema de URL                                                                                                                             |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P3                                                                                                                                                                     |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Potencial                                                                                                                                                                                            |
| Estado en develop (f967dee)          | No verificado                                                                                                                                                                                        |
| CWE                                  | CWE-79, CWE-601                                                                                                                                                                                      |
| OWASP / referencias                  | API3:2023; ASVS 5                                                                                                                                                                                    |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | API-008                                                                                                                                                                                              |
| Fase / tipo de remediación           | Fase 2 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `ies/schemas/create-ies.schema.ts` (`website: z.url().optional()`), reutilizado por `update-ies.schema.ts`; Zod 4 acepta `javascript:`/`data:` salvo opción `protocol` (comportamiento no verificado sin node_modules).

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** En entorno de pruebas, `PATCH /ies/:id` con `website="javascript:alert(1)"` y comprobar el valor devuelto.

### 3. Análisis

**Descripción.** El valor se guarda y se devuelve a todos los roles; XSS almacenado si el frontend lo pinta como `href`.

**Causa raíz.** Validación sin restricción de protocolo.

**Condiciones de explotación.** ADMIN escribe; frontend lo usa como enlace.

**Impacto técnico.** XSS almacenado en el consumidor.

**Impacto de negocio.** Compromiso de sesiones de usuarios.

**Controles existentes.** Solo ADMIN con `ies:configure` escribe.

**Riesgo residual.** Bajo.

### 4. Remediación

**Solución recomendada.** `z.url({ protocol: /^https?$/ })` y `.max(2048)`; sanear en el frontend.

**Alternativas.** Validación en el cliente.

**Archivos/componentes afectados.** app/src/modules/ies/schemas/*.ts

**Impacto de la corrección.** Ninguno.

**Esfuerzo estimado.** S (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Ninguna.

**Prueba de regresión.** Caso en `ies.schemas.spec.ts`: `javascript:` y `data:` -> 400.

**Criterios de aceptación.** Esquemas distintos de http/https devuelven 400.

---

<a id="f-062"></a>

## F-062 - Avisos de alertas de riesgo: se marcan como enviados antes de enviar, sin reintento, y barridos sin líder en cada réplica

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-062                                                                                                                                                                                                |
| Título                               | Avisos de alertas de riesgo: se marcan como enviados antes de enviar, sin reintento, y barridos sin líder en cada réplica                                                                            |
| Severidad consolidada                | P3 (Baja) - main no aplicable / develop P3                                                                                                                                                           |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | No aplicable                                                                                                                                                                                         |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-754, CWE-703, CWE-362                                                                                                                                                                            |
| OWASP / referencias                  | A04:2021                                                                                                                                                                                             |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DV-014                                                                                                                                                                                               |
| Fase / tipo de remediación           | Fase 2 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `notifications/alert-notice.service.ts:24-45` (`claimAlert` marca `notifiedAt` antes de enviar; `deliver` captura el error y no reintenta); `alert-sweep.service.ts:42-50` (timers `setInterval` en cada instancia; también `RiskWorker` y `ReportExportWorker`).

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Simular fallo SMTP y doble ejecución del barrido en entorno de pruebas.

### 3. Análisis

**Descripción.** Un fallo SMTP deja una alerta HIGH sin notificación; el barrido completo se repite en cada réplica cada 15 min.

**Causa raíz.** Sin outbox ni líder.

**Condiciones de explotación.** SMTP caído; varias réplicas.

**Impacto técnico.** Alerta no notificada; carga multiplicada.

**Impacto de negocio.** Estudiantes en riesgo sin aviso.

**Controles existentes.** `claim*` atómicos evitan duplicados.

**Riesgo residual.** Medio-bajo.

### 4. Remediación

**Solución recomendada.** Marcar como enviado tras el éxito con reintentos y tope (outbox) o contador de intentos; lock advisory/lease por barrido; alerta si una alerta lleva más de N minutos sin notificar.

**Alternativas.** Cola de mensajes.

**Archivos/componentes afectados.** app/src/modules/notifications/**

**Impacto de la corrección.** Ninguno.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Ninguna.

**Prueba de regresión.** Fallo del mailer reintenta; con 3 réplicas solo una ejecuta el barrido.

**Criterios de aceptación.** Alertas HIGH notificadas con reintento y un único barrido.

---

<a id="f-063"></a>

## F-063 - La promoción ignora `academicStatus = FAILED` cuando hay reglas configuradas: un beneficiario reprobado puede quedar ELIGIBLE

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-063                                                                                                                                                                                                |
| Título                               | La promoción ignora `academicStatus = FAILED` cuando hay reglas configuradas: un beneficiario reprobado puede quedar ELIGIBLE                                                                        |
| Severidad consolidada                | P3 (Baja) - main no aplicable / develop P3                                                                                                                                                           |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | No aplicable                                                                                                                                                                                         |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-840, CWE-841                                                                                                                                                                                     |
| OWASP / referencias                  | API6:2023                                                                                                                                                                                            |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | Revisión independiente (2026-12-21); no figura entre los 160 identificadores de los informes de los agentes (N-2); equivalente en el inventario del equipo: F-GRP-002                                |
| Fase / tipo de remediación           | Fase 2 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `modules/promotions/rules/promotion-evaluator.rules.ts:263-301`: cuando hay reglas (de modelo o globales) solo bloquean las marcadas `blocking` (`:274-282`); el estado académico únicamente se consulta para `AT_RISK` (`:289`, REQUIRES_DECISION). `FAILED` no se consulta; solo la rama sin reglas usa `evaluateStatusFallback` (`:265-267`).
- Un beneficiario con `academicStatus = FAILED` queda ELIGIBLE si ninguna regla configurada mira la nota. Es una integridad de decisión del beneficio (promoción), no un acceso indebido.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** En un entorno de pruebas, configurar reglas de promoción sin una regla bloqueante sobre la nota y evaluar a un beneficiario sintético con estado académico FAILED; comprobar que la clasificación es ELIGIBLE.

### 3. Análisis

**Descripción.** La evaluación de promociones trata la ausencia de una regla sobre la nota como aprobación implícita: un beneficiario reprobado puede promoverse si las reglas configuradas no incluyen el estado académico.

**Causa raíz.** La rama con reglas solo evalúa las reglas y `AT_RISK`; `FAILED` solo se contempla en la rama de respaldo sin reglas.

**Condiciones de explotación.** Reglas de promoción configuradas sin una regla bloqueante sobre el estado académico y un beneficiario con estado FAILED.

**Impacto técnico.** Clasificación ELIGIBLE incorrecta que alimenta la ejecución de la promoción.

**Impacto de negocio.** Promoción de beneficiarios que no cumplen el criterio académico; afecta a la integridad del beneficio.

**Controles existentes.** Módulo revisado solo en parte: no se verificaron controles compensatorios.

**Riesgo residual.** Medio-bajo; el módulo se revisó solo en parte.

### 4. Remediación

**Solución recomendada.** Tratar `FAILED` como bloqueante por defecto (NOT_ELIGIBLE o REQUIRES_DECISION) también cuando hay reglas configuradas, o exigir que la configuración incluya una regla sobre el estado académico.

**Alternativas.** Validar al guardar la política que exista al menos una regla bloqueante sobre la nota.

**Archivos/componentes afectados.** app/src/modules/promotions/rules/promotion-evaluator.rules.ts

**Impacto de la corrección.** Algunos beneficiarios hoy ELIGIBLE pasarán a REQUIRES_DECISION o NOT_ELIGIBLE.

**Esfuerzo estimado.** S (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-043 (segregación de funciones en promociones).

**Prueba de regresión.** Prueba unitaria de `evaluate` con reglas no bloqueantes y `academicStatus = FAILED`: la clasificación no debe ser ELIGIBLE.

**Criterios de aceptación.** Un beneficiario con FAILED nunca se clasifica ELIGIBLE, con o sin reglas configuradas.

---

<a id="f-064"></a>

## F-064 - El cierre de la condonación queda bloqueado de forma permanente por cualquier plan que no esté COMPLETED

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-064                                                                                                                                                                                                |
| Título                               | El cierre de la condonación queda bloqueado de forma permanente por cualquier plan que no esté COMPLETED                                                                                             |
| Severidad consolidada                | P3 (Baja) - main no aplicable / develop P3                                                                                                                                                           |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | No aplicable                                                                                                                                                                                         |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-840, CWE-400                                                                                                                                                                                     |
| OWASP / referencias                  | API6:2023                                                                                                                                                                                            |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | Revisión independiente (2026-12-21); no figura entre los 160 identificadores de los informes de los agentes (N-3); equivalente en el inventario del equipo: F-CON-03; relacionado con F-040 y F-042  |
| Fase / tipo de remediación           | Fase 2 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `modules/condonation-plans/services/closure.service.ts:47-59`: `close` exige ADMIN y, tras `assertClosureReady`, rechaza con 409 "Other plans remain incomplete" si el beneficiario tiene cualquier otro plan con estado distinto de COMPLETED (`:58-59`).
- Los estados finales de un plan distintos de COMPLETED (REJECTED, PARTIAL, NOT_COMPLETED) y los borradores abandonados cuentan como incompletos; no hay ruta para anular o eliminar un plan (revisión del enum y de los controladores del módulo).

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** En un entorno de pruebas, crear dos planes para un beneficiario sintético, dejar uno en borrador o REJECTED y completar el otro; intentar emitir el cierre y comprobar el 409.

### 3. Análisis

**Descripción.** Un borrador abandonado o un plan rechazado impide para siempre el cierre administrativo de la condonación del beneficiario, sin vía de anulación.

**Causa raíz.** La regla de cierre exige que todos los planes estén COMPLETED y el modelo no tiene un estado de anulación.

**Condiciones de explotación.** Beneficiario con más de un plan, alguno no COMPLETED (incluidos borradores creados por el propio estudiante, ver F-060).

**Impacto técnico.** Bloqueo de un flujo de negocio sin recuperación por la API.

**Impacto de negocio.** Beneficiarios que cumplen no pueden recibir la condonación; correcciones por SQL manual sin traza.

**Controles existentes.** El cierre exige ADMIN, bloqueo del beneficiario y auditoría.

**Riesgo residual.** Medio-bajo.

### 4. Remediación

**Solución recomendada.** Definir con negocio qué planes cuentan para el cierre (p. ej. solo el vigente) y añadir un estado o una operación de anulación auditada para planes abandonados o rechazados.

**Alternativas.** Ignorar en la regla de cierre los planes REJECTED y los borradores sin actividad.

**Archivos/componentes afectados.** app/src/modules/condonation-plans/**

**Impacto de la corrección.** Cambia la regla de cierre; requiere decisión funcional.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-040, F-042.

**Prueba de regresión.** Cierre con un plan REJECTED y otro COMPLETED: debe poder emitirse (o devolver un error accionable según la regla acordada).

**Criterios de aceptación.** Existe una vía auditada para anular planes abandonados y el cierre deja de bloquearse por ellos.

---

<a id="f-065"></a>

## F-065 - El enlace de recuperación e invitación se codifica dos veces (`encodeURI`) y responde 403 INVALID_CALLBACK_URL; el envío del correo es síncrono y abre una sesión SMTP por mensaje

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                                        |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-065                                                                                                                                                                                                                        |
| Título                               | El enlace de recuperación e invitación se codifica dos veces (`encodeURI`) y responde 403 INVALID_CALLBACK_URL; el envío del correo es síncrono y abre una sesión SMTP por mensaje                                           |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P3                                                                                                                                                                                             |
| Prioridad de remediación             | P3 (corregido en rama local, pendiente de integrar)                                                                                                                                                                          |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                                                   |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                                                   |
| CWE                                  | CWE-116, CWE-172, CWE-208                                                                                                                                                                                                    |
| OWASP / referencias                  | ASVS 2.5 (recuperación de credenciales); API4:2023                                                                                                                                                                           |
| CVSS v4.0                            | No calculado: es un defecto funcional de disponibilidad de la recuperación de cuenta, sin vector de explotación de confidencialidad o integridad.                                                                            |
| IDs originales (informes de agentes) | Revisión independiente (2026-12-21); no figura entre los 160 identificadores de los informes de los agentes (N-4); equivalente en el inventario del equipo: F-IAM-001; el `await` del envío es el oráculo ID-008 (ver F-017) |
| Fase / tipo de remediación           | Fase 1 - Recomendada                                                                                                                                                                                                         |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `modules/mail/mail.service.ts:253` (main `:142`): `const safeUrl = encodeURI(url)` se aplica a la URL que genera Better Auth, que ya trae `callbackURL` codificado (`http%3A%2F%2F...`); `encodeURI` convierte cada `%` en `%25` (`http%253A%252F%252F...`). Al abrir el enlace el backend decodifica una sola vez, obtiene `http%3A%2F%2F...` (ni una URL válida ni un origen permitido) y responde 403 `INVALID_CALLBACK_URL`: el navegador nunca llega a la ruta `/reset-password` del frontend, que sí existe y cambia la contraseña cuando se le entrega el token directamente. Afecta también a la invitación de cuentas (mismo método de envío de enlaces).
- Estado de la corrección: **corregido en la rama local `fix/password-recovery-email` (cambios sin commitear en un worktree local, sin fusionar), pendiente de integrar.** El cambio sustituye `encodeURI` por `escapeHtml(url)` en el HTML y deja la URL intacta en el texto plano, con pruebas en `mail.service.spec.ts`.
- `modules/password-recovery/password-reset-notifier.ts:26` (`await this.mail.sendPasswordRecoveryEmail(...)`): Better Auth espera el envío antes de responder a `POST /auth/forgot-password`. Con una cuenta inexistente la respuesta tarda unos 10 ms; con una existente tarda lo que tarde SMTP (de 1 a 3 s habituales y hasta 10 + 10 + 15 s por los tiempos de espera de `mail.module.ts:72-74`): es el oráculo de tiempo de F-017. La rama saca el envío de la petición (envío en segundo plano con conjunto de pendientes y `OnModuleDestroy`).
- `mail.module.ts:65-76` no usa `pool`: cada correo abre una conexión SMTP nueva con STARTTLS e inicio de sesión. El 2026-12-21 el equipo observó dos rechazos del proveedor (`EAUTH`, código 454, "Too many login attempts") que el backend traga (`password-reset-notifier.ts:28-33`) para no revelar si la cuenta existe: la pantalla muestra "Solicitud recibida" pero el correo no sale. La rama añade `pool: true, maxConnections: 2, maxMessages: 100`.
- El fallo de codificación fue observado por el equipo (403 al abrir el enlace) y figura como reproducido con better-auth 1.7.30 en memoria en el inventario previo (F-IAM-001); esta auditoría lo confirmó por lectura de código sin ejecutar la aplicación.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** En desarrollo, solicitar la recuperación de una cuenta de prueba, abrir el enlace del correo y comprobar el 403 `INVALID_CALLBACK_URL` (el `callbackURL` aparece como `http%253A...`); medir la latencia de `forgot-password` con cuenta existente e inexistente.

### 3. Análisis

**Descripción.** El enlace de recuperación (y el de invitación) llega roto al usuario, por lo que la única vía de recuperación y de activación de cuentas por correo no funciona; además el envío síncrono añade un oráculo de tiempo y el patrón de una sesión SMTP por correo provoca rechazos del proveedor que quedan ocultos.

**Causa raíz.** Doble codificación de una URL ya codificada; envío de correo dentro de la petición HTTP; transporte SMTP sin reutilización de conexiones; error de envío tragado por diseño.

**Condiciones de explotación.** Uso normal del flujo de recuperación o invitación; los rechazos del proveedor dependen del volumen de correos.

**Impacto técnico.** Recuperación e invitación inoperantes; correos perdidos sin señal visible; diferencia de tiempo entre cuentas existentes e inexistentes.

**Impacto de negocio.** Estudiantes y operadores no pueden activar o recuperar su cuenta; carga de soporte; revelación de existencia de cuentas por tiempo (F-017).

**Controles existentes.** Enlace de un solo uso con caducidad; el error de envío no revela la existencia de la cuenta en la respuesta; corrección ya preparada en una rama local.

**Riesgo residual.** Alto para la disponibilidad hasta integrar la corrección; bajo para la confidencialidad.

### 4. Remediación

**Solución recomendada.** Integrar la rama `fix/password-recovery-email` (escape solo HTML del enlace, envío en segundo plano con cierre ordenado, transporte SMTP con `pool`) tras su revisión y fusión; añadir una prueba e2e que abra el enlace y compruebe la redirección al frontend.

**Alternativas.** Enviar el correo por una cola o outbox persistente con reintentos y métrica de fallos.

**Archivos/componentes afectados.** app/src/modules/mail/mail.service.ts, app/src/modules/mail/mail.module.ts, app/src/modules/password-recovery/password-reset-notifier.ts

**Impacto de la corrección.** Ninguno funcional; el envío deja de bloquear la respuesta.

**Esfuerzo estimado.** S (integración y prueba e2e) (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-017 (oráculo de tiempo), F-014.

**Prueba de regresión.** Pruebas unitarias de la rama (`callbackURL` sin `%25` en texto y `href`), e2e del enlace completo y prueba de tiempos de `forgot-password`.

**Criterios de aceptación.** El enlace del correo abre `/reset-password` sin 403; el correo no contiene `%25` dentro del `callbackURL`; `forgot-password` responde en tiempo comparable con cuenta existente e inexistente; no hay ráfagas de `EAUTH` 454 en un uso normal.

---

<a id="f-067"></a>

## F-067 - El estudiante puede leer su ficha de seguimiento completa (observaciones, recomendaciones, notas internas y personal que las registró)

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ID                                   | F-067                                                                                                                                                                                                  |
| Título                               | El estudiante puede leer su ficha de seguimiento completa (observaciones, recomendaciones, notas internas y personal que las registró)                                                                 |
| Severidad consolidada                | P3 (Baja) - main no aplicable / develop P3                                                                                                                                                             |
| Prioridad de remediación             | P3                                                                                                                                                                                                     |
| Estado en main (4c8631c)             | No aplicable                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Potencial                                                                                                                                                                                              |
| CWE                                  | CWE-200, CWE-359                                                                                                                                                                                       |
| OWASP / referencias                  | API3:2023                                                                                                                                                                                              |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente.   |
| IDs originales (informes de agentes) | Revisión independiente (2026-12-21); no figura entre los 160 identificadores de los informes de los agentes (N-6; regla de producto sin confirmar); equivalente en el inventario del equipo: F-TRK-011 |
| Fase / tipo de remediación           | Fase 2 - Decisión de negocio                                                                                                                                                                           |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `modules/academic-tracking/academic-tracking.controller.ts:78,130,158,250`: las consultas de fichas admiten `REPORTS_VIEW`, permiso que también tiene el estudiante (roles-permissions-matrix.md).
- `modules/academic-tracking/mapper/tracking-record.mapper.ts:34-37,56-59` devuelve `merits`, `observations`, `recommendations`, `returnComment`, `notes` y `registeredById` sin filtrar por rol.
- El inventario del equipo lo marca como F-TRK-011 y añade borradores e historial con nombres del personal. La regla de producto (qué debe ver el estudiante de su propia ficha) no está confirmada, por eso el estado es Potencial.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Con una cuenta de estudiante de pruebas, consultar su ficha de seguimiento y revisar los campos devueltos.

### 3. Análisis

**Descripción.** Un estudiante recibe campos pensados para el personal (observaciones internas, recomendaciones, notas y la identidad de quien registró), incluidos borradores.

**Causa raíz.** El mapeador no distingue por rol y el permiso de consulta es genérico.

**Condiciones de explotación.** Cuenta de estudiante con acceso a su propia ficha.

**Impacto técnico.** Exposición de contenido interno al titular.

**Impacto de negocio.** Conflictos con el personal, sesgo en observaciones futuras o exposición de datos de terceros si el texto los menciona.

**Controles existentes.** Alcance por estudiante (404 fuera de alcance).

**Riesgo residual.** Medio-bajo hasta definir la regla.

### 4. Remediación

**Solución recomendada.** Decidir qué ve el estudiante y devolver una vista reducida (sin borradores, notas internas ni `registeredById`) para el rol STUDENT.

**Alternativas.** Permiso específico `tracking:view-own` con DTO reducido.

**Archivos/componentes afectados.** app/src/modules/academic-tracking/**

**Impacto de la corrección.** El estudiante ve menos detalle.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Decisión de negocio; F-034.

**Prueba de regresión.** Tabla rol x campo: STUDENT no recibe `observations`, `notes`, `registeredById` ni borradores.

**Criterios de aceptación.** La respuesta para STUDENT contiene solo los campos aprobados por negocio.

---

<a id="f-069"></a>

## F-069 - Política de contraseñas sin hallazgo propio: mínimo de 8 caracteres, sin comprobación contra contraseñas filtradas y reglas distintas por ruta

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-069                                                                                                                                                                                                |
| Título                               | Política de contraseñas sin hallazgo propio: mínimo de 8 caracteres, sin comprobación contra contraseñas filtradas y reglas distintas por ruta                                                       |
| Severidad consolidada                | P3 (Baja) - main P3 / develop P3                                                                                                                                                                     |
| Prioridad de remediación             | P3                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-521, CWE-1391                                                                                                                                                                                    |
| OWASP / referencias                  | ASVS 2.1.1, 2.1.7, 2.1.9; A07:2021                                                                                                                                                                   |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | Revisión independiente (2026-12-21); no figura entre los 160 identificadores de los informes de los agentes (N-8); relacionado con ID-005 y API-003 (cubiertos solo en parte por F-014)              |
| Fase / tipo de remediación           | Fase 2 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `modules/password-recovery/schemas/reset-password.schema.ts:3-14`: la ruta Nest exige mínimo de 8 caracteres y una regla de composición (mayúscula, minúscula, dígito y símbolo). `modules/auth/schemas/login.schema.ts:10` indica que el mínimo de 8 solo se aplica al crear usuarios.
- Las rutas nativas de Better Auth siguen la política por defecto de la librería (no leída: No verificado) y no la regla de composición (F-014); el inventario previo reprodujo que acepta 8 letras iguales (F-IAM-002).
- No se halló comprobación contra contraseñas filtradas. La matriz ASVS marca 2.1.1, 2.1.7 y 2.1.9 como No cumple.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** En un entorno de pruebas, fijar contraseñas de 8 caracteres y repetidas por la ruta nativa y por la ruta Nest y comparar los resultados.

### 3. Análisis

**Descripción.** La política de contraseñas es corta, inconsistente entre rutas y sin defensa contra contraseñas conocidas.

**Causa raíz.** Reglas duplicadas en esquemas Zod y en la configuración de la librería, sin una política única.

**Condiciones de explotación.** Usuarios que eligen contraseñas débiles; relleno de credenciales.

**Impacto técnico.** Cuentas con contraseñas fáciles de adivinar.

**Impacto de negocio.** Mayor probabilidad de toma de cuentas, incluidas las privilegiadas (F-010).

**Controles existentes.** Throttle de login (F-007) y hash gestionado por la librería.

**Riesgo residual.** Medio.

### 4. Remediación

**Solución recomendada.** Política única de al menos 12 caracteres sin reglas de composición arbitrarias, comprobación contra una lista de contraseñas filtradas y aplicación en todas las rutas (bloqueando o cubriendo las nativas, F-014).

**Alternativas.** Delegar en un proveedor de identidad con política gestionada.

**Archivos/componentes afectados.** app/src/modules/password-recovery/schemas/**, app/src/modules/auth/config/better-auth.config.ts

**Impacto de la corrección.** Usuarios deben elegir contraseñas más largas.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-014.

**Prueba de regresión.** Matriz ruta x contraseña débil (8 iguales, común, filtrada): todas se rechazan.

**Criterios de aceptación.** Misma política en todas las rutas y rechazo de contraseñas filtradas.
