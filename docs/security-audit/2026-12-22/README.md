# Auditoría de seguridad - bdv-backend

> **CONFIDENCIAL.** Este documento describe debilidades de seguridad de un sistema en uso. NO debe publicarse en un repositorio público ni compartirse fuera del equipo autorizado.

Punto de entrada de la documentación de seguridad. Auditoría autorizada, de solo lectura, sobre `main` (`4c8631c`) y `origin/develop` (`f967dee`). Develop es lo que llegará a producción: las conclusiones se formulan sobre develop. Este conjunto de documentos no declara cobertura del 100 % ni que el sistema sea "seguro". Antes de integrarlo en el repositorio, leer [reconciliacion-develop.md](reconciliacion-develop.md): develop ya contiene una carpeta `docs/security-audit/2026-12-22/` con nombres que colisionan con los de esta.

## Alcance

Backend NestJS/Prisma/PostgreSQL (esquema por IES), autenticación better-auth, API REST `/api/v1`, importación XLSX, módulos de develop (evidencias, planes de condonación, promociones, riesgo y alertas, bienestar, autorreportes, reportes, Redis), configuración de Docker/Compose, CI/CD en GitHub Actions, cadena de suministro y privacidad. Fuera de alcance: ramas `feature/*`, `docs/reverse-engineering`, frontend, y la infraestructura real de producción (Dokploy/Traefik), no verificada. Detalle en [audit-scope.md](audit-scope.md).

## Metodología

Revisión estática y manual por ocho agentes especializados (identidad/autorización/sesión, API/AppSec, base de datos y lógica de negocio, DevSecOps/infraestructura, logging/privacidad/QA, y tres sobre develop); la profundidad varía por módulo (ver [audit-coverage.md](audit-coverage.md)) y no es una lectura línea a línea de todo el código. Un consolidador deduplicó 160 identificadores originales en 62 hallazgos con ID canónico F-NNN, reevaluó el estado en cada rama y asignó severidad P0-P4 (P0 crítica, P1 alta, P2 media, P3 baja, P4 informativa). Una revisión independiente posterior (2026-12-21, ver [methodology.md](methodology.md), sección 7) corrigió imprecisiones, ajustó severidades y añadió 8 hallazgos (F-063 a F-070), hasta un total de 70. Estados: Confirmado (evidencia directa), Potencial (depende de despliegue o librería), Mitigado, Mitigado parcialmente, No verificado, No aplicable. CVSS v4.0 no se calculó (motivo en cada hallazgo). Detalle en [methodology.md](methodology.md).

## Resumen

| Severidad      | Total consolidado | Abiertos en develop |
| -------------- | ----------------- | ------------------- |
| P0 Crítica     | 0                 | 0                   |
| P1 Alta        | 3                 | 2                   |
| P2 Media       | 14                | 14                  |
| P3 Baja        | 45                | 44                  |
| P4 Informativa | 8                 | 8                   |
| **Total**      | **70**            | **68**              |

| Estado                | En main | En develop |
| --------------------- | ------- | ---------- |
| Confirmado            | 35      | 50         |
| Potencial             | 16      | 11         |
| Mitigado              | 0       | 2          |
| Mitigado parcialmente | 0       | 1          |
| No verificado         | 2       | 6          |
| No aplicable          | 17      | 0          |
| **Total**             | **70**  | **70**     |

Denominador: 70 hallazgos consolidados (archivos en `findings/`): 62 proceden de los informes de los agentes (160 identificadores originales) y 8 (F-063 a F-070) los añadió la revisión independiente. "Abiertos en develop" excluye 2 mitigados y 0 no aplicables; el hallazgo en estado "Mitigado parcialmente" (F-013) cuenta como abierto. De los 2 P1 abiertos, F-002 es provisional (estado No verificado, asumido por prudencia). No hay hallazgos P0.

## Recomendación de preparación para producción

**Recomendación de preparación para producción (sobre develop `f967dee`): No apto con datos reales en su estado actual; pasaría a Apto con condiciones al cerrar la Fase 0 de la hoja de ruta.**

Alcance de esta conclusión: es una postura de **entrega y configuración**, no un juicio de que el código de la aplicación sea inseguro. El código de autorización, validación, SQL parametrizado y limitación de login que se revisó es sólido. **Ningún P1 es una vulnerabilidad de la aplicación en sí**: [F-001](findings/high/F-001.md) es un fallo administrativo (facturación) que deja el CI inoperante, [F-002](findings/high/F-002.md) es un control de gobierno del repositorio no verificado (P1 provisional) y [F-007](findings/high/F-007.md) está mitigado en develop.

Justificación:

1. Entrega: el CI está inoperante ([F-001](findings/high/F-001.md): desde el 2026-12-19 ningún cambio ha pasado por verificación automática; lo anterior sí pasó) y no se pudo verificar la protección de ramas ([F-002](findings/high/F-002.md), P1 provisional). Se corrige con acciones administrativas, pero mientras tanto no hay red de seguridad para lo que se despliegue.
2. Datos de salud y posibles menores sin controles de privacidad: sin registro de autorización ni finalidad ([F-031](findings/medium/F-031.md); la parte "posibles menores" es una hipótesis, porque el modelo no guarda fecha de nacimiento), cifrado de volumen y backups no verificado ([F-033](findings/medium/F-033.md), parte A) y supervisores con acceso a valores de bienestar ([F-034](findings/medium/F-034.md)). A ello se suman P2 de contenido y de flujos con beneficio económico: filtros de PDF y DOCX eludibles ([F-046](findings/medium/F-046.md)), horas de condonación autoreportadas ([F-042](findings/medium/F-042.md)) y sin cuota de almacenamiento ([F-048](findings/medium/F-048.md)). Las transiciones terminales decididas por el operador ([F-041](findings/low/F-041.md)) son una decisión de negocio pendiente (P3).
3. La configuración de producción no está verificada: `TRUST_PROXY_HOPS` ([F-008](findings/medium/F-008.md)), `NODE_ENV` ([F-019](findings/low/F-019.md); en develop solo su ausencia es fail-open), rol de BD ([F-021](findings/low/F-021.md)), TLS y backups ([F-055](findings/low/F-055.md)) dependen de un despliegue (Dokploy/Traefik) que no se pudo inspeccionar. Por eso no se puede conceder "Apto con condiciones" sin riesgo de sobreestimar.
4. Aspectos positivos que respaldan el camino a "Apto con condiciones": autorización por permiso y alcance sistemática (404 fuera de alcance), validación Zod estricta, SQL parametrizado, importador XLSX endurecido, login con límite por cuenta e IP en develop (mitigado en código, no verificado en producción), revocación de sesiones al reset (el cambio de contraseña no la fuerza), auditoría transaccional en servicios de dominio y rol de BD sin superusuario solo en el Compose de desarrollo (producción no verificada). No hay hallazgos P0.

Esta valoración no es una certificación ni una afirmación de ausencia de vulnerabilidades: los límites de la auditoría están en la sección de limitaciones.

## Controles existentes

Autorización por permiso y alcance sistemática, validación Zod estricta, SQL parametrizado, CSRF de doble envío, Helmet/CSP/HSTS, CORS sin comodín, importador XLSX endurecido, JWT EdDSA con claims requeridos y rol leído de la BD, desactivación de usuarios con revocación de sesiones, auditoría transaccional en servicios de dominio, límites de login (develop) y descargas de evidencia auditadas.

## Estado general

Develop mejora a main en login, revocación de sesiones, rol de BD, dependencias y readiness, pero añade superficie nueva (evidencias, condonación, bienestar, reportes, Redis) con riesgos propios de lógica de negocio, privacidad y disponibilidad. Los controles de entrega (CI y protección de ramas) no operan ni se pueden verificar. Los hallazgos de main mitigados en develop se indican como Mitigado y deben verificarse en producción.

## Hallazgos por severidad

### P1 - Alta (3)

- [F-001](findings/high/F-001.md) - CI/CD inoperante: ningún control automático (CodeQL, Gitleaks, Trivy, tests, lint) se ejecuta (main: Confirmado; develop: Confirmado)
- [F-002](findings/high/F-002.md) - Protección de ramas, rulesets y CODEOWNERS no exigibles ni verificados (main: No verificado; develop: No verificado)
- [F-007](findings/high/F-007.md) - Login sin throttle dedicado ni bloqueo por cuenta (fuerza bruta y agotamiento de CPU) (main: Confirmado; develop: Mitigado)

### P2 - Media (14)

- [F-003](findings/medium/F-003.md) - Sin Dependabot/Renovate y alertas de Dependabot deshabilitadas (main: Confirmado; develop: Confirmado)
- [F-008](findings/medium/F-008.md) - `TRUST_PROXY_HOPS` por defecto 0 y sin validación en producción: cubo de IP único detrás del proxy (main: Potencial; develop: Confirmado)
- [F-010](findings/medium/F-010.md) - Sin MFA para cuentas privilegiadas (ADMIN/SUPERVISOR con alcance global) (main: Confirmado; develop: Confirmado)
- [F-012](findings/medium/F-012.md) - Un operador de IES puede cambiar el correo de un estudiante y tomar su cuenta vía recuperación pública (main: Confirmado; develop: Confirmado)
- [F-013](findings/medium/F-013.md) - Reset/cambio de contraseña no revoca sesiones existentes (main: Confirmado; develop: Mitigado parcialmente (solo reset))
- [F-024](findings/medium/F-024.md) - Auditoría de la gestión de usuarios fuera de transacción y fail-open (main: Confirmado; develop: Confirmado)
- [F-028](findings/medium/F-028.md) - PII y texto libre de salud/seguimiento copiados a la bitácora inmutable (main: Confirmado; develop: Confirmado)
- [F-029](findings/medium/F-029.md) - Lecturas de datos personales y sensibles (bienestar, autorreportes, riesgo) sin auditoría de acceso (main: Confirmado; develop: Confirmado)
- [F-031](findings/medium/F-031.md) - Sin registro de autorización/finalidad ni tratamiento especial de datos sensibles y de posibles menores (main: Potencial; develop: Confirmado)
- [F-033](findings/medium/F-033.md) - Cifrado en reposo ausente para campos sensibles, evidencias y exportes (main: Potencial; develop: Confirmado)
- [F-034](findings/medium/F-034.md) - SUPERVISOR accede a valores de bienestar por risk-explanations, reportes y tendencia, contra la decisión de diseño (main: No aplicable; develop: Confirmado)
- [F-042](findings/medium/F-042.md) - Horas ejecutadas del plan de condonación autoreportadas, sin validación y sin posibilidad de corrección (main: No aplicable; develop: Confirmado)
- [F-046](findings/medium/F-046.md) - Filtros de contenido activo de PDF y DOCX eludibles (PoC en PDF; DOCX reproducido a nivel de expresión regular) (main: No aplicable; develop: Confirmado)
- [F-048](findings/medium/F-048.md) - Sin cuota de almacenamiento ni límites por subida: agotamiento de disco y de semáforos de subida (main: No aplicable; develop: Confirmado)

### P3 - Baja (45)

- [F-004](findings/low/F-004.md) - GitHub Actions y contenedores de CI no fijados por SHA/digest (main: Confirmado; develop: Confirmado)
- [F-005](findings/low/F-005.md) - Sin SBOM, firma ni provenance; SonarQube y puertas de calidad no bloquean (main: Confirmado; develop: Confirmado)
- [F-006](findings/low/F-006.md) - Dependencias con advisories en npm audit (main) y residual en develop (main: Potencial; develop: Mitigado)
- [F-009](findings/low/F-009.md) - Bloqueo dirigido de cuentas: cualquiera puede bloquear 15 min a otro usuario (incluidos ADMIN) (main: No aplicable; develop: Confirmado)
- [F-011](findings/low/F-011.md) - Creación/ascenso de ADMIN sin segundo aprobador y concentración de funciones en ADMIN (main: Potencial; develop: Confirmado)
- [F-014](findings/low/F-014.md) - Rutas nativas de better-auth (`/api/auth/*`) fuera del pipeline Nest y política de contraseña evadible (main: Confirmado; develop: Confirmado)
- [F-015](findings/low/F-015.md) - Parámetros de sesión implícitos y laxos (7 días deslizantes, sin tope absoluto ni de sesiones) (main: Potencial; develop: Potencial)
- [F-016](findings/low/F-016.md) - Eventos de autenticación sin auditoría persistente (main: Confirmado; develop: Confirmado)
- [F-017](findings/low/F-017.md) - Oráculo de tiempo y acoso por correo en recuperación de contraseña (main: Potencial; develop: Potencial)
- [F-018](findings/low/F-018.md) - El estado de la IES (INACTIVE/DRAFT) no restringe a sus operadores, estudiantes ni altas (main: Confirmado; develop: Confirmado)
- [F-019](findings/low/F-019.md) - Controles de entorno fail-open: sin `NODE_ENV=production` se activa modo desarrollo (main: cualquier otro valor; develop: valor ausente) (main: Confirmado; develop: Confirmado)
- [F-020](findings/low/F-020.md) - Credenciales de ejemplo, semilla de desarrollo y valores históricos en `.env.example` (main: Potencial; develop: Potencial)
- [F-021](findings/low/F-021.md) - Rol de base de datos con privilegios excesivos (superusuario en main; residuos en develop) (main: Confirmado; develop: Potencial)
- [F-022](findings/low/F-022.md) - Aislamiento entre IES (tenants) solo en la aplicación: sin RLS ni rol por tenant (main: Potencial; develop: Potencial)
- [F-023](findings/low/F-023.md) - Inmutabilidad de `audit_logs` dependiente del rol de BD, sin hash-chain ni copia externa ni prueba del trigger (main: Confirmado; develop: Potencial)
- [F-025](findings/low/F-025.md) - Brechas en pruebas de seguridad (interceptor de auditoría, `/audit-entries`, aislamiento, sesiones, concurrencia) (main: Confirmado; develop: Confirmado)
- [F-026](findings/low/F-026.md) - Auditoría de servicios sin IP de origen, sin request id ni access log (main: Confirmado; develop: Confirmado)
- [F-027](findings/low/F-027.md) - Posible PII en logs de aplicación: sin filtro global de excepciones (main: Potencial; develop: Potencial)
- [F-030](findings/low/F-030.md) - La descarga de reportes exportados (PII masiva) no se audita (main: No aplicable; develop: Confirmado)
- [F-032](findings/low/F-032.md) - Sin mecanismos de supresión, rectificación ni retención para datos personales (main: Confirmado; develop: Confirmado)
- [F-035](findings/low/F-035.md) - Minimización de PII: listados sin enmascarar, celdas pequeñas en dashboard, correos de alerta con nombre y evidencias sensibles (main: Confirmado; develop: Confirmado)
- [F-036](findings/low/F-036.md) - Oráculos de existencia entre IES: documento, correo y beneficiario (409/404 distintos, validación masiva) (main: Confirmado; develop: Confirmado)
- [F-037](findings/low/F-037.md) - La reapertura global de un periodo no reabre las IES que ya cerraron (main: Confirmado; develop: Confirmado)
- [F-038](findings/low/F-038.md) - Transiciones leer-luego-escribir sin bloqueo ni CAS y consistencia entre reapertura, devolución y promociones (main: Potencial; develop: Potencial)
- [F-039](findings/low/F-039.md) - Máquinas de estado e historiales sin protección en la base de datos (main: Confirmado; develop: No verificado)
- [F-040](findings/low/F-040.md) - La cuenta del estudiante y el plan de condonación no se atan al estado del beneficiario (main: Confirmado; develop: Confirmado)
- [F-041](findings/low/F-041.md) - Un operador de IES puede decidir estados terminales del beneficiario (GRADUATED, BENEFIT_LOST, WITHDRAWN) sin Secretaría (main: Confirmado; develop: Confirmado)
- [F-043](findings/low/F-043.md) - Segregación de funciones débil en promociones, alertas de riesgo y correcciones de bienestar (main: Potencial; develop: Confirmado)
- [F-044](findings/low/F-044.md) - Importación masiva: abuso funcional (correos de invitación y cuentas), sin cuotas ni registro de lote (main: Confirmado; develop: Confirmado)
- [F-045](findings/low/F-045.md) - Exportes de reportes sin tope de filas ni de memoria; archivo almacenado en la BD (main: No aplicable; develop: Confirmado)
- [F-047](findings/low/F-047.md) - Sin antimalware ni desarme de contenido; imágenes validadas solo por firma (main: No aplicable; develop: Confirmado)
- [F-049](findings/low/F-049.md) - `/health/ready` público, sin throttle y con consulta a PostgreSQL en cada llamada (main: No aplicable; develop: Confirmado)
- [F-050](findings/low/F-050.md) - Evidencias: carpeta por número de documento (PII en la ruta), fallos con documentos no alfanuméricos, subida sin comprobar periodo/registro, sin borrado (main: No aplicable; develop: Confirmado)
- [F-051](findings/low/F-051.md) - Redis como frontera de confianza: contexto de autenticación sin firmar, `v8.deserialize`, una sola credencial y sin TLS (main: No aplicable; develop: Confirmado)
- [F-053](findings/low/F-053.md) - Límites de tasa en memoria o dependientes de Redis opcional; `login_attempts` sin purga (main: Confirmado; develop: Confirmado)
- [F-054](findings/low/F-054.md) - Dockerfile y Compose sin endurecimiento de producción (digests, HEALTHCHECK, target dev como root, servicios con credenciales de dueño) (main: Confirmado; develop: Confirmado)
- [F-055](findings/low/F-055.md) - Sin TLS verificado hacia PostgreSQL y sin política de respaldo, retención ni recuperación (main: No verificado; develop: No verificado)
- [F-056](findings/low/F-056.md) - Robustez de BD: conexiones anidadas en transacciones, vistas eliminadas durante migraciones, restricciones NOT VALID y marcas de tiempo (main: Potencial; develop: No verificado)
- [F-058](findings/low/F-058.md) - `website` de datos de contacto de la IES acepta cualquier esquema de URL (main: Potencial; develop: No verificado)
- [F-062](findings/low/F-062.md) - Avisos de alertas de riesgo: se marcan como enviados antes de enviar, sin reintento, y barridos sin líder en cada réplica (main: No aplicable; develop: Confirmado)
- [F-063](findings/low/F-063.md) - La promoción ignora `academicStatus = FAILED` cuando hay reglas configuradas: un beneficiario reprobado puede quedar ELIGIBLE (main: No aplicable; develop: Confirmado)
- [F-064](findings/low/F-064.md) - El cierre de la condonación queda bloqueado de forma permanente por cualquier plan que no esté COMPLETED (main: No aplicable; develop: Confirmado)
- [F-065](findings/low/F-065.md) - El enlace de recuperación e invitación se codifica dos veces (`encodeURI`) y responde 403 INVALID_CALLBACK_URL; el envío del correo es síncrono y abre una sesión SMTP por mensaje (main: Confirmado; develop: Confirmado)
- [F-067](findings/low/F-067.md) - El estudiante puede leer su ficha de seguimiento completa (observaciones, recomendaciones, notas internas y personal que las registró) (main: No aplicable; develop: Potencial)
- [F-069](findings/low/F-069.md) - Política de contraseñas sin hallazgo propio: mínimo de 8 caracteres, sin comprobación contra contraseñas filtradas y reglas distintas por ruta (main: Confirmado; develop: Confirmado)

### P4 - Informativa (8)

- [F-052](findings/informational/F-052.md) - Revocación con caché de contexto de autenticación: ventanas de hasta 5 minutos y cambios que no la invalidan (main: No aplicable; develop: Confirmado)
- [F-057](findings/informational/F-057.md) - Endurecimiento menor de API: `Cache-Control`, límites de entrada, contrato OpenAPI y dependencias sin uso (main: Confirmado; develop: No verificado)
- [F-059](findings/informational/F-059.md) - Higiene del repositorio: SECURITY.md incompleto, scripts de instalación, `.gitignore`, tokens de verificación en claro y comportamientos de better-auth no verificados (main: Confirmado; develop: Confirmado)
- [F-060](findings/informational/F-060.md) - Reglas de datos menores: programas con beneficiarios vigentes, número de documento sin forma canónica, borradores ilimitados (main: Confirmado; develop: Confirmado)
- [F-061](findings/informational/F-061.md) - Observabilidad: sin alertas, métricas ni rotación/retención de logs (main: Confirmado; develop: Confirmado)
- [F-066](findings/informational/F-066.md) - Los rechazos previos al `ThrottlerGuard` (401, 403, CSRF) no consumen cuota de límite por IP (main: Potencial; develop: Potencial)
- [F-068](findings/informational/F-068.md) - El límite `ip-requests` del login cuenta también los inicios de sesión correctos: un NAT universitario puede quedar bloqueado (main: No aplicable; develop: Confirmado)
- [F-070](findings/informational/F-070.md) - Sin procedimiento de rotación de `BETTER_AUTH_SECRET`, `COOKIE_SECRET` y la clave JWKS (main: Potencial; develop: Potencial)

## Principales riesgos

1. [F-001](findings/high/F-001.md) - CI/CD inoperante y merges sin verificación (P1)
2. [F-002](findings/high/F-002.md) - Protección de ramas y CODEOWNERS no verificadas (P1 provisional)
3. [F-042](findings/medium/F-042.md) - Horas de condonación autoreportadas sin validación (beneficio económico) (P2)
4. [F-041](findings/low/F-041.md) - El operador de IES decide estados terminales del beneficiario (P3, decisión de negocio pendiente)
5. [F-046](findings/medium/F-046.md) - Bypass de los filtros de PDF (PoC) y de DOCX (P2)
6. [F-048](findings/medium/F-048.md) - Sin cuota de almacenamiento: DoS por una cuenta de estudiante (P2)
7. [F-034](findings/medium/F-034.md) - SUPERVISOR accede a valores de bienestar contra la decisión de diseño (P2)
8. [F-031](findings/medium/F-031.md) - Sin registro de autorización/finalidad para datos sensibles y posibles menores (P2)
9. [F-033](findings/medium/F-033.md) - Sin cifrado en reposo verificado (P2; parte A, de volumen y backups, es de la Fase 0)
10. [F-008](findings/medium/F-008.md) - `TRUST_PROXY_HOPS` sin validar: DoS global del login tras el proxy (P2)
11. [F-024](findings/medium/F-024.md) - Auditoría de usuarios fail-open y fuera de transacción (P2)
12. [F-012](findings/medium/F-012.md) - Toma de cuenta de estudiante por cambio de correo (P2)
13. [F-010](findings/medium/F-010.md) - Sin MFA para ADMIN/SUPERVISOR (P2)
14. [F-029](findings/medium/F-029.md) - Lecturas sensibles sin auditoría de acceso (P2)
15. [F-028](findings/medium/F-028.md) - Datos personales y texto libre de salud en la bitácora inmutable (P2)
16. [F-065](findings/low/F-065.md) - El enlace de recuperación llega roto (403 INVALID_CALLBACK_URL); corregido en rama, pendiente de integrar (P3)

## Matriz de controles

| Control                                                                       | Estado en main                                       | Estado en develop                                                                                          | Hallazgos relacionados                                                                                                                                                                                                                  |
| ----------------------------------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Autenticación JWT EdDSA, sesión y usuario verificados en BD en cada petición  | Efectivo                                             | Efectivo (con caché de contexto en Redis)                                                                  | [F-015](findings/low/F-015.md), [F-052](findings/informational/F-052.md)                                                                                                                                                                |
| Autorización RBAC por permiso + alcance IES/estudiante (404 fuera de alcance) | Efectivo                                             | Efectivo, con excepciones de política                                                                      | [F-034](findings/medium/F-034.md), [F-041](findings/low/F-041.md), [F-043](findings/low/F-043.md)                                                                                                                                       |
| Anti fuerza bruta en login                                                    | Ausente                                              | Mitigado en código (por correo, IP y volumen); no verificado en producción                                 | [F-007](findings/high/F-007.md), [F-008](findings/medium/F-008.md), [F-009](findings/low/F-009.md)                                                                                                                                      |
| MFA para cuentas privilegiadas                                                | Ausente                                              | Ausente                                                                                                    | [F-010](findings/medium/F-010.md)                                                                                                                                                                                                       |
| Sesiones y recuperación de contraseña                                         | Parcial (no revoca al reset)                         | Parcial (el reset revoca; `change-password` no; enlace de recuperación roto por doble codificación, F-065) | [F-013](findings/medium/F-013.md), [F-015](findings/low/F-015.md), [F-017](findings/low/F-017.md), [F-065](findings/low/F-065.md)                                                                                                       |
| Superficie nativa de better-auth                                              | Expuesta                                             | Parcial (sign-in con throttle; update-user deshabilitado)                                                  | [F-014](findings/low/F-014.md)                                                                                                                                                                                                          |
| CSRF, CORS, Helmet/CSP/HSTS                                                   | Efectivo (CSRF omitido en rutas de sesión, mitigado) | Efectivo                                                                                                   | [F-014](findings/low/F-014.md), [F-019](findings/low/F-019.md)                                                                                                                                                                          |
| Validación de entrada (Zod estricto) y límites                                | Efectivo con huecos menores                          | Efectivo                                                                                                   | [F-057](findings/informational/F-057.md), [F-058](findings/low/F-058.md)                                                                                                                                                                |
| Inyección SQL                                                                 | Sin hallazgos                                        | Sin hallazgos                                                                                              | -                                                                                                                                                                                                                                       |
| Subida e importación de archivos                                              | XLSX endurecido                                      | XLSX endurecido; evidencias con bypass de PDF y sin cuota                                                  | [F-044](findings/low/F-044.md), [F-046](findings/medium/F-046.md), [F-047](findings/low/F-047.md), [F-048](findings/medium/F-048.md)                                                                                                    |
| Auditoría                                                                     | Parcial (usuarios fail-open, sin IP, con PII)        | Parcial (más escrituras cubiertas, lecturas sin auditar)                                                   | [F-016](findings/low/F-016.md), [F-023](findings/low/F-023.md), [F-024](findings/medium/F-024.md), [F-026](findings/low/F-026.md), [F-028](findings/medium/F-028.md), [F-029](findings/medium/F-029.md), [F-030](findings/low/F-030.md) |
| Aislamiento entre IES                                                         | En aplicación                                        | En aplicación                                                                                              | [F-022](findings/low/F-022.md), [F-039](findings/low/F-039.md)                                                                                                                                                                          |
| Privilegios de BD                                                             | Superusuario                                         | Rol sin superusuario con grants amplios (solo en el Compose de desarrollo; producción no verificada)       | [F-021](findings/low/F-021.md)                                                                                                                                                                                                          |
| Cifrado en tránsito y en reposo                                               | No verificado                                        | Ausente en reposo; TLS a BD no verificado                                                                  | [F-033](findings/medium/F-033.md), [F-055](findings/low/F-055.md)                                                                                                                                                                       |
| Privacidad (autorización, retención, supresión)                               | Ausente                                              | Ausente                                                                                                    | [F-031](findings/medium/F-031.md), [F-032](findings/low/F-032.md), [F-035](findings/low/F-035.md)                                                                                                                                       |
| Configuración y secretos                                                      | Fail-open por `NODE_ENV`                             | Validación parcial                                                                                         | [F-019](findings/low/F-019.md), [F-020](findings/low/F-020.md), [F-008](findings/medium/F-008.md)                                                                                                                                       |
| Redis                                                                         | No utilizado                                         | Dos instancias con ACL; frontera de confianza débil                                                        | [F-051](findings/low/F-051.md), [F-052](findings/informational/F-052.md), [F-053](findings/low/F-053.md)                                                                                                                                |
| CI/CD, protección de ramas, dependencias                                      | Inoperante / no verificado                           | Igual                                                                                                      | [F-001](findings/high/F-001.md), [F-002](findings/high/F-002.md), [F-003](findings/medium/F-003.md), [F-004](findings/low/F-004.md), [F-005](findings/low/F-005.md), [F-006](findings/low/F-006.md)                                     |
| Contenedores y despliegue                                                     | Compose de desarrollo                                | Compose de desarrollo con mejoras                                                                          | [F-054](findings/low/F-054.md), [F-055](findings/low/F-055.md), [F-061](findings/informational/F-061.md)                                                                                                                                |

## Plan de remediación

[remediation-roadmap.md](remediation-roadmap.md): Fase 0 = 15, Fase 1 = 9, Fase 2 = 30, Fase 3 = 9, Fase 4 = 7 (total 70); F-033 se divide en dos partes: la parte A (cifrado de volumen/BD y backups) es de la Fase 0 y la parte B (cifrado de campo) figura además en la Fase 3. Por tipo: obligatorias antes de producción = 14, decisiones de negocio = 10, recomendadas = 42, arquitectónicas = 4. Registro completo en [risk-register.md](risk-register.md).

## Falsos positivos descartados y no aplicables

| Elemento                                                                                                                             | Resultado                                                | Motivo                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `prisma` y `mysql2` marcados high por `npm audit` (GHSA-f763-mv98-7rv9)                                                              | No aplica                                                | El proyecto usa PostgreSQL (`pg`, `@prisma/adapter-pg`); la inyección requiere MySQL con `NO_BACKSLASH_ESCAPES`. El arreglo propuesto por npm es un downgrade a prisma 6.19.3, no aceptable.                                                                                                                                                               |
| `fflate` 0.8.2 (GHSA-px8p-9vwx-vf98, bucle infinito en `unzipSync` con ZIP64 malformado)                                             | Descartado como explotable en main; corregido en develop | El código usa la API de streaming `Unzip` con límites de tamaño, entradas y bytes descomprimidos; develop ya usa 0.8.4.                                                                                                                                                                                                                                    |
| `glob`/`minimatch` vía `@nestjs-modules/mailer`                                                                                      | Bajo, sin entrada de usuario                             | No hay patrones controlados por el usuario; develop aplica overrides.                                                                                                                                                                                                                                                                                      |
| `undici`/`tmp` high                                                                                                                  | No llega a runtime                                       | Solo herramientas de desarrollo/CI.                                                                                                                                                                                                                                                                                                                        |
| Inyección SQL                                                                                                                        | No encontrada                                            | Todo SQL crudo parametrizado con `Prisma.sql`; en main hay un único `Prisma.raw` (identificador validado por regex y CHECK); en develop hay 17 usos en 11 archivos, todos con nombre de esquema validado (`^ies_[a-z0-9_]{2,40}$`, regex en `tenant-prisma.service.ts:15` y CHECK en BD) o con nombres de columna constantes; `ORDER BY` por lista blanca. |
| SSRF, redirecciones abiertas, path traversal, ejecución de comandos                                                                  | No encontrados en el código revisado                     | Sin `fetch`/`axios`/`res.redirect`/`child_process` con entrada de usuario; rutas de almacenamiento confinadas.                                                                                                                                                                                                                                             |
| Registro público y mass assignment de rol/IES por `/api/auth/update-user`                                                            | Mitigado                                                 | `disableSignUp`, campos `input:false` (prueba con 400); `update-user` deshabilitado en develop.                                                                                                                                                                                                                                                            |
| Omisión de CSRF en login/refresh/logout                                                                                              | Mitigado (ver [F-014](findings/low/F-014.md))            | Autorización por Bearer, SameSite, preflight CORS y comprobación de Origin.                                                                                                                                                                                                                                                                                |
| XSS en correos, XXE/zip-bomb/macros en XLSX, inyección de fórmulas en exportes                                                       | Mitigado                                                 | Escape HTML, importador endurecido y exportes `inlineStr` con prefijo `'`.                                                                                                                                                                                                                                                                                 |
| `.gitleaksignore` (9 fingerprints)                                                                                                   | No validado                                              | Descritos como placeholders o credenciales de prueba; gitleaks no estaba instalado.                                                                                                                                                                                                                                                                        |
| Módulos solo en BD en main (BL-014)                                                                                                  | No aplicable en develop                                  | Los módulos ya tienen API en develop.                                                                                                                                                                                                                                                                                                                      |
| Health solo liveness (LG-010), reset sin revocar sesiones (PV-007), IP desde XFF (API-004), login sin límite (ID-001/API-001/LG-011) | Resueltos o mitigados en develop                         | Ver [F-007](findings/high/F-007.md), [F-013](findings/medium/F-013.md), [F-049](findings/low/F-049.md).                                                                                                                                                                                                                                                    |

## Limitaciones

- Sin `node_modules`: no se leyó el código de better-auth, csrf-csrf, zod, multer, fflate ni `@nestjs/throttler`; los comportamientos por defecto de librerías están marcados Potencial o No verificado.
- Sin ejecución dinámica de la aplicación ni de las pruebas (sin dependencias, sin Docker/Testcontainers): la evidencia es estática, con dos excepciones: la prueba de concepto del filtro de PDF ([F-046](findings/medium/F-046.md)), ejecutada con la función real y fflate 0.8.4 fuera del repositorio, y la reproducción del bypass del filtro de DOCX, hecha por la revisión independiente solo a nivel de expresión regular con copias literales del código (no se ejecutó con fflate).
- Ley 1581 de 2012 y Decreto 1377 de 2013 (compilado en el DUR 1074 de 2015): no se pudo verificar contra fuente oficial (timeouts y certificado no verificable); las referencias legales son de conocimiento general y no constituyen asesoría jurídica.
- Despliegue real (Dokploy, Traefik, TLS, variables de producción, redes, volúmenes, backups) y permisos de BD en producción: no verificados. Protección de ramas, rulesets, secretos de la organización y tags: no verificados (sin permisos de administrador; el plan de GitHub no expone rulesets).
- Docker daemon apagado y gitleaks/Trivy no instalados: no se construyó la imagen ni se escaneó el historial con gitleaks (solo regex sobre 295 commits de todas las ramas, sin garantía equivalente).
- `npm audit` usa la base de advisories remota consultada en la fecha de la auditoría.
- Ramas `feature/*` y `docs/reverse-engineering` fuera de alcance; develop se analizó sobre una copia exportada del commit `f967dee`.
- Ningún informe de agente declara cobertura del 100 %; módulos revisados solo en parte: promotions, condonation-plans, programs, grading (parcial), parseo de archivos Office/OLE (`compound-file.ts`), `docs/user-guide/manual-de-usuario.pdf` (binario de 18 MB), `plan.md` secciones 7-12, y las pruebas solo por títulos y búsquedas.
- La severidad y las estimaciones de esfuerzo son juicio del consolidador; CVSS v4.0 no se calculó (motivo en cada hallazgo).

## Índice

### Documentos de esta consolidación

- [executive-summary.md](executive-summary.md)
- [risk-register.md](risk-register.md)
- [remediation-roadmap.md](remediation-roadmap.md)
- [findings/README.md](findings/README.md)

### Alcance y metodología

- [audit-scope.md](audit-scope.md)
- [methodology.md](methodology.md) (incluye la sección 7, Revisión independiente)
- [audit-coverage.md](audit-coverage.md)
- [reconciliacion-develop.md](reconciliacion-develop.md) (relación con la auditoría previa del equipo y hallazgos nuevos de esta versión)
- [security-testing.md](security-testing.md)

### Arquitectura y modelado

- [security-architecture.md](security-architecture.md)
- [threat-model.md](threat-model.md)
- [attack-surface.md](attack-surface.md)

### Controles por dominio

- [authentication.md](authentication.md)
- [authorization.md](authorization.md)
- [session-management.md](session-management.md)
- [api-security.md](api-security.md)
- [frontend-security.md](frontend-security.md)
- [database-security.md](database-security.md)
- [redis-security.md](redis-security.md)
- [business-logic-security.md](business-logic-security.md)
- [infrastructure-security.md](infrastructure-security.md)
- [devsecops.md](devsecops.md)
- [supply-chain-security.md](supply-chain-security.md)
- [privacy.md](privacy.md)
- [logging-and-monitoring.md](logging-and-monitoring.md)

### Matrices

- [roles-permissions-matrix.md](roles-permissions-matrix.md)
- [endpoint-security-matrix.md](endpoint-security-matrix.md)
- [asvs-compliance-matrix.md](asvs-compliance-matrix.md)

### Diagramas

- [diagrams/trust-boundaries.md](diagrams/trust-boundaries.md)
- [diagrams/data-flow.md](diagrams/data-flow.md)
- [diagrams/authentication-flow.md](diagrams/authentication-flow.md)
- [diagrams/authorization-flow.md](diagrams/authorization-flow.md)
- [diagrams/session-lifecycle.md](diagrams/session-lifecycle.md)
