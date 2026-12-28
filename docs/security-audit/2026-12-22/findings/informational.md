# Hallazgos informativos (P4)

> **CONFIDENCIAL.** Este documento describe debilidades de seguridad de un sistema en uso. NO debe publicarse en un repositorio público ni compartirse fuera del equipo autorizado.

8 hallazgos. Volver al [índice de hallazgos](README.md) | [Registro de riesgos](../risk-register.md) | [Hoja de ruta](../remediation-roadmap.md) | [README](../README.md)

<a id="f-052"></a>

## F-052 - Revocación con caché de contexto de autenticación: ventanas de hasta 5 minutos y cambios que no la invalidan

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-052                                                                                                                                                                                                |
| Título                               | Revocación con caché de contexto de autenticación: ventanas de hasta 5 minutos y cambios que no la invalidan                                                                                         |
| Severidad consolidada                | P4 (Informativa) - main no aplicable / develop P4 (reducida desde P3 en la revisión independiente)                                                                                                   |
| Prioridad de remediación             | P4                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | No aplicable                                                                                                                                                                                         |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-613, CWE-362                                                                                                                                                                                     |
| OWASP / referencias                  | A07:2021                                                                                                                                                                                             |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DX-009, DV-020                                                                                                                                                                                       |
| Fase / tipo de remediación           | Fase 4 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `redis-auth-context-cache.ts:10-14,57,103-129`: idle 30 s, máximo 5 min; si `changing()` falla, esa instancia marca `stale` y al recuperarse incrementa el `epoch` global (`:121-128`, clave `auth:epoch` en Redis), con lo que descarta las entradas de todas las réplicas: la ventana "otras réplicas conservan entradas" solo existe durante una partición entre una instancia y Redis; `users.service.ts:67,81` y `better-auth.config.ts:74` anuncian el cambio antes de confirmar la escritura (marca de 30 s); estado de IES y de beneficiario no pasan por `changing()`.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Con dos instancias y Redis degradado, desactivar un usuario y probar su JWT en la otra instancia.

### 3. Análisis

**Descripción.** Un usuario desactivado o con rol cambiado puede conservar acceso hasta 5 min en el caso degradado (partición entre una instancia y Redis) y, sin ese caso, en los cambios que no llaman a `changing()` (estado de la IES y del beneficiario). Sobrestimado como P3: reformulado y reducido a P4 por la revisión independiente.

**Causa raíz.** Invalidación previa a la confirmación de la escritura y cambios de IES y beneficiario sin `changing()`.

**Condiciones de explotación.** Fallo de Redis durante el cambio.

**Impacto técnico.** Permisos obsoletos.

**Impacto de negocio.** Acceso residual breve.

**Controles existentes.** Acotado por `session.expiresAt`; versión + marca + STORE condicional.

**Riesgo residual.** Bajo-medio.

### 4. Remediación

**Solución recomendada.** Anunciar también después del commit; en fallo, bajar TTL a 0 (el `epoch` global en Redis ya cubre la mayor parte del caso degradado); llamar `changing()` en cambios de IES y estado del beneficiario; reducir máximo a 60 s.

**Alternativas.** Desactivar caché de contexto para ADMIN.

**Archivos/componentes afectados.** app/src/database/redis/redis-auth-context-cache.ts, users.service.ts

**Impacto de la corrección.** Ninguno.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-018.

**Prueba de regresión.** Redis caído durante `changeStatus` -> 401 inmediato en otra instancia.

**Criterios de aceptación.** Desactivación efectiva de inmediato en todas las réplicas.

---

<a id="f-057"></a>

## F-057 - Endurecimiento menor de API: `Cache-Control`, límites de entrada, contrato OpenAPI y dependencias sin uso

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-057                                                                                                                                                                                                |
| Título                               | Endurecimiento menor de API: `Cache-Control`, límites de entrada, contrato OpenAPI y dependencias sin uso                                                                                            |
| Severidad consolidada                | P4 (Informativa) - main P4 / develop P4                                                                                                                                                              |
| Prioridad de remediación             | P4                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | No verificado                                                                                                                                                                                        |
| CWE                                  | CWE-524, CWE-1284, CWE-1059, CWE-1104                                                                                                                                                                |
| OWASP / referencias                  | API4:2023, API9:2023; ASVS 8.2                                                                                                                                                                       |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | API-013, API-014, API-015, API-017                                                                                                                                                                   |
| Fase / tipo de remediación           | Fase 4 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- Solo `config/csrf.ts:87` fija `no-store`; `pagination.schema.ts:3-4` (`page` sin máximo), identificadores sin `max`, arrays de ventanas sin `max`; `docs/openapi.json` sin 429, sin `/csrf-token`, sin `X-CSRF-Token` ni `/api/auth/*`; `loginSchema` es `z.object` (descarta campos).

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** `curl -i` sobre `GET /beneficiaries`; `GET /academic-periods?page=9007199254740991`.

### 3. Análisis

**Descripción.** Respuestas autenticadas cacheables por el navegador, paginación profunda costosa y contrato desalineado.

**Causa raíz.** Detalles no cubiertos.

**Condiciones de explotación.** Equipos compartidos; usuario autenticado.

**Impacto técnico.** Datos en caché local; consultas costosas.

**Impacto de negocio.** Bajo.

**Controles existentes.** `Cache-Control: no-store` solo en token CSRF; Zod estricto en el resto.

**Riesgo residual.** Bajo.

### 4. Remediación

**Solución recomendada.** Middleware `Cache-Control: no-store` bajo `/api`; `page.max(100000)`, `.max(100)` en identificadores y `.max(24)` en arrays; documentar CSRF y 429 en OpenAPI con regla spectral; quitar `@fastify/static`.

**Alternativas.** Paginación por cursor.

**Archivos/componentes afectados.** app/src/app.setup.ts, common/schemas, docs/openapi.json

**Impacto de la corrección.** Ninguno.

**Esfuerzo estimado.** S (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Ninguna.

**Prueba de regresión.** e2e de cabecera y de `page` fuera de rango (400).

**Criterios de aceptación.** Todas las respuestas bajo `/api/v1` incluyen `no-store`; `page=9007199254740991` devuelve 400.

---

<a id="f-059"></a>

## F-059 - Higiene del repositorio: SECURITY.md incompleto, scripts de instalación, `.gitignore`, tokens de verificación en claro y comportamientos de better-auth no verificados

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-059                                                                                                                                                                                                |
| Título                               | Higiene del repositorio: SECURITY.md incompleto, scripts de instalación, `.gitignore`, tokens de verificación en claro y comportamientos de better-auth no verificados                               |
| Severidad consolidada                | P4 (Informativa) - main P4 / develop P4                                                                                                                                                              |
| Prioridad de remediación             | P4                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Confirmado                                                                                                                                                                                           |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-1104, CWE-312, CWE-640                                                                                                                                                                           |
| OWASP / referencias                  | Scorecard Security-Policy; A05:2021                                                                                                                                                                  |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | DO-015, DO-016, ID-012, ID-016, DP-016 (`docs/user-guide/manual-de-usuario.pdf` de 18 MB no revisado)                                                                                                |
| Fase / tipo de remediación           | Fase 4 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `.github/SECURITY.md:5` sin canal de reporte y enlace relativo roto (`specs/security.md`); afirma controles que hoy no corren (F-001).
- `package.json:39` `postinstall` ejecuta `prisma generate`; `allowScripts` (:103-107) no es un control nativo de npm 11.4.2; husky evitable con `--no-verify`.
- `password-link-invitation.ts:44-62`: fila `verification` con `reset-password:<token>` en claro (formato interno de better-auth), múltiples tokens vivos, invitación 48 h; token de sesión posiblemente en el cuerpo de login; `JwksClient` ante `kid` desconocido podría reconsultar JWKS (No verificado).

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Revisión documental y de configuración.

### 3. Análisis

**Descripción.** Hallazgos menores de gobernanza y de acoplamiento a detalles internos de la librería.

**Causa raíz.** Detalles no revisados.

**Condiciones de explotación.** Varias.

**Impacto técnico.** Bajo.

**Impacto de negocio.** Bajo.

**Controles existentes.** Lockfile v3 con integridad, `--ignore-scripts` en Dockerfile, tokens de 24 caracteres CSPRNG y un solo uso.

**Riesgo residual.** Bajo.

### 4. Remediación

**Solución recomendada.** Añadir canal (correo o Private Vulnerability Reporting) y corregir enlace; verificar `allowScripts`; invalidar tokens previos al emitir uno nuevo y test de contrato de invitación; verificar tras `npm ci` los comportamientos de better-auth marcados No verificado.

**Alternativas.** Ninguna.

**Archivos/componentes afectados.** .github/SECURITY.md, app/package.json, users/password-link-invitation.ts

**Impacto de la corrección.** Ninguno.

**Esfuerzo estimado.** S (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Ninguna.

**Prueba de regresión.** Test de contrato: invitación creada y consumida por `/auth/reset-password`.

**Criterios de aceptación.** SECURITY.md con canal y enlace válido; tokens previos invalidados.

---

<a id="f-060"></a>

## F-060 - Reglas de datos menores: programas con beneficiarios vigentes, número de documento sin forma canónica, borradores ilimitados

### 1. Identificación

| Campo                                | Valor                                                                                                                        |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-060                                                                                                                        |
| Título                               | Reglas de datos menores: programas con beneficiarios vigentes, número de documento sin forma canónica, borradores ilimitados |
| Severidad consolidada                | P4 (Informativa) - main P4 / develop P4                                                                                      |
| Prioridad de remediación             | P4                                                                                                                           |
| Estado en main (4c8631c)             | Confirmado                                                                                                                   |
| Estado en develop (f967dee)          | Confirmado                                                                                                                   |
| CWE                                  | CWE-1284, CWE-770                                                                                                            |
| OWASP / referencias                  | API6:2023                                                                                                                    |
| CVSS v4.0                            | No calculado: son inconsistencias menores de reglas de datos, sin vector de explotación.                                     |
| IDs originales (informes de agentes) | BL-009, BL-013, DV-023, BL-014 (no aplicable en develop)                                                                     |
| Fase / tipo de remediación           | Fase 4 - Recomendada                                                                                                         |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `programs.service.ts:140-195` permite reducir duración o desactivar un programa sin revisar beneficiarios vigentes; en main `create-beneficiary.schema.ts:10` solo hace `trim` (la unicidad global distingue '1.234.567' de '1234567'); en develop `create-beneficiary.schema.ts:10-17` normaliza únicamente el formato con puntos de miles, y otros separadores o espacios internos no se normalizan; `condonation-plans.controller.ts:59-61,131-132` permite a STUDENT crear borradores sin tope.
- BL-014 (módulos solo en BD en main) deja de aplicar en develop: los módulos ya tienen API.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Reducir la duración de un programa con beneficiarios en semestres altos; registrar el mismo documento con y sin separadores.

### 3. Análisis

**Descripción.** Inconsistencias de datos y crecimiento de filas sin tope.

**Causa raíz.** Validaciones solo al crear.

**Condiciones de explotación.** Uso normal.

**Impacto técnico.** Duplicados de la misma persona; datos incoherentes.

**Impacto de negocio.** Bajo.

**Controles existentes.** Validación al registrar.

**Riesgo residual.** Bajo.

### 4. Remediación

**Solución recomendada.** Rechazar reducción de duración con `current_semester` mayor; normalizar documento (separadores, mayúsculas) y patrón por tipo; tope de borradores por beneficiario.

**Alternativas.** Advertencias en UI.

**Archivos/componentes afectados.** programs, beneficiaries, condonation-plans

**Impacto de la corrección.** Ninguno.

**Esfuerzo estimado.** S (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Ninguna.

**Prueba de regresión.** Casos unitarios por regla.

**Criterios de aceptación.** Cada regla rechazada con 409/400.

---

<a id="f-061"></a>

## F-061 - Observabilidad: sin alertas, métricas ni rotación/retención de logs

### 1. Identificación

| Campo                                | Valor                                                                                                              |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| ID                                   | F-061                                                                                                              |
| Título                               | Observabilidad: sin alertas, métricas ni rotación/retención de logs                                                |
| Severidad consolidada                | P4 (Informativa) - main P4 / develop P4                                                                            |
| Prioridad de remediación             | P4                                                                                                                 |
| Estado en main (4c8631c)             | Confirmado                                                                                                         |
| Estado en develop (f967dee)          | Confirmado                                                                                                         |
| CWE                                  | CWE-778                                                                                                            |
| OWASP / referencias                  | A09:2021                                                                                                           |
| CVSS v4.0                            | No calculado: es una carencia de observabilidad (alertas, métricas, retención), sin vector de explotación directo. |
| IDs originales (informes de agentes) | LG-009, LG-010 (resuelto en develop), DX-011 (alertas)                                                             |
| Fase / tipo de remediación           | Fase 3 - Recomendada                                                                                               |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `docker-compose.yml` sin `logging:` (rotación); sin definición de retención para `audit_logs` ni logs; sin métricas ni alertas (picos 401/403, 'Failed to audit', memoria de Redis); `/health` solo liveness en main (develop añade `/health/ready`).

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Revisión de configuración.

### 3. Análisis

**Descripción.** No hay detección operativa de incidentes.

**Causa raíz.** No implementado.

**Condiciones de explotación.** Siempre.

**Impacto técnico.** Incidentes no detectados.

**Impacto de negocio.** Respuesta tardía.

**Controles existentes.** Logs JSON en producción; `/health/ready` en develop.

**Riesgo residual.** Medio-bajo.

### 4. Remediación

**Solución recomendada.** Driver de logs con rotación, envío a SIEM, alertas sobre fallos de auditoría, 401/403 y memoria de Redis, política de retención documentada.

**Alternativas.** Alertas básicas de la plataforma.

**Archivos/componentes afectados.** docker-compose.yml, infraestructura

**Impacto de la corrección.** Operación.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** Infraestructura.

**Prueba de regresión.** Alerta de prueba disparada.

**Criterios de aceptación.** Alertas configuradas y retención documentada.

---

<a id="f-066"></a>

## F-066 - Los rechazos previos al `ThrottlerGuard` (401, 403, CSRF) no consumen cuota de límite por IP

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                    |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-066                                                                                                                                                                                                    |
| Título                               | Los rechazos previos al `ThrottlerGuard` (401, 403, CSRF) no consumen cuota de límite por IP                                                                                                             |
| Severidad consolidada                | P4 (Informativa) - main P4 / develop P4                                                                                                                                                                  |
| Prioridad de remediación             | P4                                                                                                                                                                                                       |
| Estado en main (4c8631c)             | Potencial                                                                                                                                                                                                |
| Estado en develop (f967dee)          | Potencial                                                                                                                                                                                                |
| CWE                                  | CWE-770, CWE-307                                                                                                                                                                                         |
| OWASP / referencias                  | API4:2023                                                                                                                                                                                                |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente.     |
| IDs originales (informes de agentes) | Revisión independiente (2026-12-21); no figura entre los 160 identificadores de los informes de los agentes (N-5); equivalente en el inventario del equipo: F-SEC-02 (reproducido con la API de pruebas) |
| Fase / tipo de remediación           | Fase 4 - Recomendada                                                                                                                                                                                     |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `api-security.md:13` documenta el orden "autenticación -> `ThrottlerGuard` global -> autorización"; `config/throttle.ts:41` registra `ClientThrottlerGuard` como `APP_GUARD`. Las peticiones rechazadas antes de ese guard (JWT inválido, 403 de permiso o de CSRF) no consumen cuota.
- El inventario previo del equipo reportó 150 tokens inválidos seguidos con 401 sin ningún 429 (F-SEC-02). No se confirmó en ejecución en esta auditoría.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** En un entorno de pruebas, enviar una ráfaga de peticiones con un JWT inválido y comprobar si alguna recibe 429.

### 3. Análisis

**Descripción.** Una ráfaga de peticiones con credenciales inválidas no tiene límite por IP; solo la verificación de cada token consume CPU.

**Causa raíz.** El orden de los guards pone la autenticación antes del limitador.

**Condiciones de explotación.** Acceso anónimo a cualquier ruta protegida.

**Impacto técnico.** Consumo de CPU por verificación de firmas; sin impacto directo en datos.

**Impacto de negocio.** Degradación de disponibilidad bajo abuso.

**Controles existentes.** Verificación EdDSA barata; límites de login propios (F-007); proxy inverso con sus propios límites (No verificado).

**Riesgo residual.** Bajo.

### 4. Remediación

**Solución recomendada.** Aplicar un límite por IP antes del guard de autenticación (middleware) o contar también los rechazos.

**Alternativas.** Delegar el límite en el proxy (Traefik).

**Archivos/componentes afectados.** app/src/config/throttle.ts, app/src/app.setup.ts

**Impacto de la corrección.** Ninguno funcional.

**Esfuerzo estimado.** M (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-008 (IP real del cliente).

**Prueba de regresión.** Ráfaga de 150 tokens inválidos desde una IP: a partir del umbral debe responder 429.

**Criterios de aceptación.** Las peticiones rechazadas por autenticación o CSRF también consumen cuota por IP.

---

<a id="f-068"></a>

## F-068 - El límite `ip-requests` del login cuenta también los inicios de sesión correctos: un NAT universitario puede quedar bloqueado

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-068                                                                                                                                                                                                |
| Título                               | El límite `ip-requests` del login cuenta también los inicios de sesión correctos: un NAT universitario puede quedar bloqueado                                                                        |
| Severidad consolidada                | P4 (Informativa) - main no aplicable / develop P4                                                                                                                                                    |
| Prioridad de remediación             | P4                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | No aplicable                                                                                                                                                                                         |
| Estado en develop (f967dee)          | Confirmado                                                                                                                                                                                           |
| CWE                                  | CWE-770                                                                                                                                                                                              |
| OWASP / referencias                  | API4:2023                                                                                                                                                                                            |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | Revisión independiente (2026-12-21); no figura entre los 160 identificadores de los informes de los agentes (N-7)                                                                                    |
| Fase / tipo de remediación           | Fase 4 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- `modules/auth/config/login-throttle.ts:42` (`take(this.key('ip-requests', ip), limits.requestsPerIp)`) cuenta toda petición de login por IP antes de verificar la contraseña; `config/rate-limits.ts:11` fija 300 por 15 minutos. El resultado correcto solo libera `ip-failures` y el contador del correo.
- Revisión estática; sin prueba de carga.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** En un entorno de pruebas, con un solo origen de IP, realizar más de 300 inicios de sesión correctos en 15 minutos y comprobar el 429.

### 3. Análisis

**Descripción.** Detrás de un NAT (campus, red institucional) los usuarios legítimos comparten IP: 300 logins en 15 minutos pueden bloquear a todos.

**Causa raíz.** El contador por IP no distingue éxito de fallo.

**Condiciones de explotación.** Muchos usuarios legítimos con la misma IP pública y `TRUST_PROXY_HOPS` bien configurado (F-008).

**Impacto técnico.** Denegación de servicio por volumen legítimo.

**Impacto de negocio.** Estudiantes sin acceso en horas pico.

**Controles existentes.** El umbral es configurable (`LOGIN_MAX_REQUESTS_PER_IP`).

**Riesgo residual.** Bajo.

### 4. Remediación

**Solución recomendada.** Descontar los inicios correctos del contador por IP o subir el umbral según el tamaño real de las redes institucionales; monitorizar los 429.

**Alternativas.** Límite por IP solo para fallos.

**Archivos/componentes afectados.** app/src/modules/auth/config/login-throttle.ts

**Impacto de la corrección.** Ninguno funcional.

**Esfuerzo estimado.** S (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-007, F-008.

**Prueba de regresión.** Prueba unitaria: 400 logins correctos desde una IP no producen 429.

**Criterios de aceptación.** Los inicios de sesión correctos no agotan el cupo por IP.

---

<a id="f-070"></a>

## F-070 - Sin procedimiento de rotación de `BETTER_AUTH_SECRET`, `COOKIE_SECRET` y la clave JWKS

### 1. Identificación

| Campo                                | Valor                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID                                   | F-070                                                                                                                                                                                                |
| Título                               | Sin procedimiento de rotación de `BETTER_AUTH_SECRET`, `COOKIE_SECRET` y la clave JWKS                                                                                                               |
| Severidad consolidada                | P4 (Informativa) - main P4 / develop P4                                                                                                                                                              |
| Prioridad de remediación             | P4                                                                                                                                                                                                   |
| Estado en main (4c8631c)             | Potencial                                                                                                                                                                                            |
| Estado en develop (f967dee)          | Potencial                                                                                                                                                                                            |
| CWE                                  | CWE-320, CWE-798                                                                                                                                                                                     |
| OWASP / referencias                  | ASVS 6.4.1, 6.4.2; A02:2021                                                                                                                                                                          |
| CVSS v4.0                            | No calculado: el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; no se asigna una puntuación sin evidencia suficiente. |
| IDs originales (informes de agentes) | Revisión independiente (2026-12-21); no figura entre los 160 identificadores de los informes de los agentes (N-9); equivalente en el inventario del equipo: F-SEC-09; relacionado con F-020          |
| Fase / tipo de remediación           | Fase 4 - Recomendada                                                                                                                                                                                 |

La conclusión de preparación para producción se formula sobre develop. Las rutas de archivo son relativas a `app/` salvo indicación.

### 2. Evidencia

- No se halló, en el repositorio ni en la documentación, un procedimiento de rotación de `BETTER_AUTH_SECRET` (protege cookies, la clave privada JWKS y, si falta `COOKIE_SECRET`, el CSRF) ni de las claves Ed25519; F-020 solo ordena rotar tras confirmar el uso de valores de ejemplo.
- La matriz ASVS marca 6.4.1 como No cumple sin un hallazgo propio. La producción no se pudo inspeccionar.

**Cómo reproducir (solo en entorno autorizado, con datos de prueba):** Revisión documental: buscar un runbook de rotación y comprobar el efecto de cambiar la variable en un entorno de pruebas (invalida sesiones y JWKS).

### 3. Análisis

**Descripción.** Ante una fuga de un secreto no existe un camino documentado y probado para rotarlo sin romper sesiones o claves de firma.

**Causa raíz.** Ausencia de procedimiento y de soporte para dos claves vigentes durante una transición.

**Condiciones de explotación.** Compromiso o sospecha de compromiso de un secreto.

**Impacto técnico.** Rotación improvisada con riesgo de indisponibilidad.

**Impacto de negocio.** Respuesta lenta ante un incidente.

**Controles existentes.** Secretos fuera del repositorio; validación de longitud mínima al arrancar.

**Riesgo residual.** Bajo.

### 4. Remediación

**Solución recomendada.** Documentar y probar un runbook de rotación (orden, impacto en sesiones y JWKS, ventana de doble clave) y registrar fechas de rotación.

**Alternativas.** Gestor de secretos con rotación automática.

**Archivos/componentes afectados.** docs (runbook), configuración de despliegue

**Impacto de la corrección.** Ninguno funcional.

**Esfuerzo estimado.** S (estimación del consolidador: S < 1 día, M 1-3 días, L > 3 días; no medida).

**Dependencias.** F-020.

**Prueba de regresión.** Ensayo de rotación en un entorno de pruebas con verificación de sesiones y JWKS.

**Criterios de aceptación.** Runbook aprobado y ensayado; rotación registrada.
