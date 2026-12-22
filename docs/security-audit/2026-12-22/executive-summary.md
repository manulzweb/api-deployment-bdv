# Resumen ejecutivo

> **CONFIDENCIAL.** Este documento describe debilidades de seguridad de un sistema en uso. NO debe publicarse en un repositorio público ni compartirse fuera del equipo autorizado.

## Contexto

Auditoría de seguridad autorizada de `bdv-backend` (NestJS, Prisma 7, PostgreSQL con un esquema por IES, better-auth, Redis en develop). Se auditaron `main` (`4c8631c`) y `origin/develop` (`f967dee`); develop es lo que llegará a producción y es la base de las conclusiones. Ocho agentes especializados produjeron borradores que se consolidaron aquí: 160 identificadores originales se deduplicaron (entre agentes y entre ramas) en 62 hallazgos con ID canónico F-001 a F-062. Una revisión independiente posterior (2026-12-21, ver [methodology.md](methodology.md), sección 7) corrigió imprecisiones, ajustó severidades y añadió 8 hallazgos (F-063 a F-070): 70 en total.

## Conclusión

**Recomendación de preparación para producción (sobre develop `f967dee`): No apto con datos reales en su estado actual; pasaría a Apto con condiciones al cerrar la Fase 0 de la hoja de ruta.**

Alcance de esta conclusión: es una postura de **entrega y configuración**, no un juicio de que el código de la aplicación sea inseguro. El código de autorización, validación, SQL parametrizado y limitación de login que se revisó es sólido. **Ningún P1 es una vulnerabilidad de la aplicación en sí**: [F-001](findings/high/F-001.md) es un fallo administrativo (facturación) que deja el CI inoperante, [F-002](findings/high/F-002.md) es un control de gobierno del repositorio no verificado (P1 provisional) y [F-007](findings/high/F-007.md) está mitigado en develop.

Justificación:

1. Entrega: el CI está inoperante ([F-001](findings/high/F-001.md): desde el 2026-12-19 ningún cambio ha pasado por verificación automática; lo anterior sí pasó) y no se pudo verificar la protección de ramas ([F-002](findings/high/F-002.md), P1 provisional). Se corrige con acciones administrativas, pero mientras tanto no hay red de seguridad para lo que se despliegue.
2. Datos de salud y posibles menores sin controles de privacidad: sin registro de autorización ni finalidad ([F-031](findings/medium/F-031.md); la parte "posibles menores" es una hipótesis, porque el modelo no guarda fecha de nacimiento), cifrado de volumen y backups no verificado ([F-033](findings/medium/F-033.md), parte A) y supervisores con acceso a valores de bienestar ([F-034](findings/medium/F-034.md)). A ello se suman P2 de contenido y de flujos con beneficio económico: filtros de PDF y DOCX eludibles ([F-046](findings/medium/F-046.md)), horas de condonación autoreportadas ([F-042](findings/medium/F-042.md)) y sin cuota de almacenamiento ([F-048](findings/medium/F-048.md)). Las transiciones terminales decididas por el operador ([F-041](findings/low/F-041.md)) son una decisión de negocio pendiente (P3).
3. La configuración de producción no está verificada: `TRUST_PROXY_HOPS` ([F-008](findings/medium/F-008.md)), `NODE_ENV` ([F-019](findings/low/F-019.md); en develop solo su ausencia es fail-open), rol de BD ([F-021](findings/low/F-021.md)), TLS y backups ([F-055](findings/low/F-055.md)) dependen de un despliegue (Dokploy/Traefik) que no se pudo inspeccionar. Por eso no se puede conceder "Apto con condiciones" sin riesgo de sobreestimar.
4. Aspectos positivos que respaldan el camino a "Apto con condiciones": autorización por permiso y alcance sistemática (404 fuera de alcance), validación Zod estricta, SQL parametrizado, importador XLSX endurecido, login con límite por cuenta e IP en develop (mitigado en código, no verificado en producción), revocación de sesiones al reset (el cambio de contraseña no la fuerza), auditoría transaccional en servicios de dominio y rol de BD sin superusuario solo en el Compose de desarrollo (producción no verificada). No hay hallazgos P0.

Esta valoración no es una certificación ni una afirmación de ausencia de vulnerabilidades: los límites de la auditoría están en la sección de limitaciones.

## Conteos (calculados de los archivos de hallazgos)

| Severidad      | Total consolidado | Abiertos en develop |
| -------------- | ----------------- | ------------------- |
| P0 Crítica     | 0                 | 0                   |
| P1 Alta        | 3                 | 2                   |
| P2 Media       | 14                | 14                  |
| P3 Baja        | 45                | 44                  |
| P4 Informativa | 8                 | 8                   |
| **Total**      | **70**            | **68**              |

Denominador: 70 hallazgos consolidados (archivos en `findings/`): 62 proceden de los informes de los agentes (160 identificadores originales) y 8 (F-063 a F-070) los añadió la revisión independiente. "Abiertos en develop" excluye 2 mitigados y 0 no aplicables; el hallazgo en estado "Mitigado parcialmente" (F-013) cuenta como abierto. De los 2 P1 abiertos, F-002 es provisional (estado No verificado, asumido por prudencia). No hay hallazgos P0.

| Estado                | En main | En develop |
| --------------------- | ------- | ---------- |
| Confirmado            | 35      | 50         |
| Potencial             | 16      | 11         |
| Mitigado              | 0       | 2          |
| Mitigado parcialmente | 0       | 1          |
| No verificado         | 2       | 6          |
| No aplicable          | 17      | 0          |
| **Total**             | **70**  | **70**     |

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

## Qué funciona bien

Autorización por permiso y alcance con 404 fuera de alcance; validación de entrada estricta; SQL parametrizado; importador XLSX endurecido; límites de login por cuenta e IP (mitigado en código, no verificado en producción), revocación de sesiones al reset (`change-password` no la fuerza) y rol de BD sin superusuario solo en el Compose de desarrollo de develop (producción no verificada); auditoría transaccional en los servicios de dominio; descargas de evidencias auditadas con falla cerrada.

## Plan

La [hoja de ruta](remediation-roadmap.md) agrupa los hallazgos en cinco fases: Fase 0 (15 elementos, bloqueantes y decisiones previas a producción), Fase 1 (9), Fase 2 (30), Fase 3 (9) y Fase 4 (7); F-033 se divide (la parte A, de volumen y backups, es de la Fase 0). Las decisiones de negocio (consentimiento y datos sensibles, transiciones terminales, verificación de horas, visibilidad del supervisor) requieren al titular del producto y a asesoría jurídica.

## Falsos positivos descartados y elementos no aplicables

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

Más detalle en el [README](README.md) y el [registro de riesgos](risk-register.md).
