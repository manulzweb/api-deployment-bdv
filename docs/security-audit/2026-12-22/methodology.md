# Metodología

> **CONFIDENCIAL: USO INTERNO DEL EQUIPO AUTORIZADO.** Este documento forma parte de una auditoría de seguridad autorizada. **No publicar en repositorio público.** No contiene secretos ni datos personales.

Fecha: 2026-12-21. Alcance: [audit-scope.md](audit-scope.md). Cobertura real: [audit-coverage.md](audit-coverage.md).

## 1. Enfoque

Revisión estática de solo lectura con lectura manual del código, apoyada en búsquedas por patrón, análisis del historial git, consultas a la API de GitHub, `npm audit` y un único PoC acotado. Cada agente produjo un borrador por especialidad; un redactor técnico (este conjunto de documentos) y un consolidador unifican el resultado. Las afirmaciones se apoyan en archivo y línea del commit auditado; lo que depende del comportamiento de una librería no instalada o del despliegue real se marca Potencial o No verificado.

Limitaciones que condicionan todo el trabajo (detalle en [audit-scope.md](audit-scope.md), sección 4):

- Sin `node_modules`: no se leyó el código de better-auth, csrf-csrf, `@nestjs/throttler`, `@nestjs/authentication`/`authorization`, zod, multer, fflate, `@prisma/adapter-pg`.
- No se ejecutaron las pruebas ni la aplicación; las "verificaciones por prueba" son lecturas de los tests, no ejecuciones.
- Sin acceso a producción ni a la configuración administrativa de GitHub.

## 2. Estándares y marcos de referencia

Se usan como marcos de clasificación y de trazabilidad. Ninguno se declara "cumplido" ni "certificado".

| Marco                                                                                    | Uso en la auditoría                                                                                                                                  | Observaciones                                                                                                                                                             |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OWASP ASVS 4.0.3, nivel 2 como objetivo                                                  | Matriz [asvs-compliance-matrix.md](asvs-compliance-matrix.md) por capítulo y requisito                                                               | La numeración de requisitos proviene del conocimiento del revisor; no se contrastó con la fuente oficial en esta sesión (sin verificación en línea). Marcado en la matriz |
| OWASP ASVS 5.0                                                                           | Correspondencia por capítulo y tema, no por requisito                                                                                                | La numeración de 5.0 difiere de 4.0.3; no se mapeó requisito a requisito                                                                                                  |
| OWASP Top 10:2021                                                                        | Etiqueta de categoría en los hallazgos (A01 a A10)                                                                                                   |                                                                                                                                                                           |
| OWASP API Security Top 10:2023                                                           | Etiqueta de categoría (API1 a API10)                                                                                                                 |                                                                                                                                                                           |
| CWE                                                                                      | Un CWE principal por hallazgo, asignado por el agente                                                                                                | No se validó cada CWE de forma independiente                                                                                                                              |
| STRIDE                                                                                   | Modelo de amenazas ([threat-model.md](threat-model.md))                                                                                              |                                                                                                                                                                           |
| CVSS v4.0                                                                                | **No se calculó vector CVSS** para los hallazgos. Se usó la escala P0 a P4 (sección 5). La equivalencia cualitativa de la sección 5.2 es orientativa | Si se requiere puntuación CVSS v4.0, debe calcularse por hallazgo con el entorno de despliegue real                                                                       |
| NIST SSDF (SP 800-218)                                                                   | Referencia para prácticas de desarrollo seguro y de cadena de suministro (PO, PS, PW, RV) en DevSecOps                                               | Referencia, sin evaluación formal de madurez                                                                                                                              |
| SLSA                                                                                     | Referencia de nivel de integridad de build (DO-004, DO-012: nivel aproximado 0 a 1)                                                                  | Estimación cualitativa del agente                                                                                                                                         |
| OpenSSF Scorecard                                                                        | Referencia de controles (Branch-Protection, Pinned-Dependencies, Dependency-Update-Tool, Signed-Releases, SAST, Security-Policy)                     | No se ejecutó la herramienta Scorecard; los nombres son la lista de comprobaciones usada como criterio                                                                    |
| OWASP CI/CD Security Risks                                                               | Referencia en DO-xxx (CICD-SEC-1, 3, 4, 9)                                                                                                           |                                                                                                                                                                           |
| CIS Docker Benchmark / CIS PostgreSQL                                                    | Referencia en DO-006, DO-010, DO-014                                                                                                                 | Sin ejecución de `docker-bench` ni de pruebas CIS                                                                                                                         |
| Ley 1581 de 2012 y Decreto 1377 de 2013 (Colombia, hoy compilado en el DUR 1074 de 2015) | Contexto de privacidad en PV-xxx y DP-xxx                                                                                                            | **No verificado** contra fuente oficial; no es asesoría jurídica                                                                                                          |

## 3. Reparto de agentes y borradores

| Agente                                              | Rama      | Ámbito                                                                                                | Borrador                | IDs                                                                        |
| --------------------------------------------------- | --------- | ----------------------------------------------------------------------------------------------------- | ----------------------- | -------------------------------------------------------------------------- |
| Identity / Authorization / Session                  | `main`    | Autenticación, sesión, JWT, recuperación de contraseña, RBAC, aislamiento por IES, CSRF               | `identity.md`           | `ID-001` a `ID-016` (16)                                                   |
| API Security y AppSec backend                       | `main`    | Pipeline Nest, validación, rutas nativas de Better Auth, importación XLSX y archivos, cabeceras, CORS | `api.md`                | `API-001` a `API-017` (17)                                                 |
| Database y lógica de negocio                        | `main`    | Roles de BD, multi-tenant por esquema, triggers, auditoría, máquinas de estado, concurrencia          | `db-bizlogic.md`        | `DB-001` a `DB-019` (19) y `BL-001` a `BL-015` (15)                        |
| DevSecOps e infraestructura                         | `main`    | CI/CD, cadena de suministro, secretos, Docker, Compose, dependencias, Redis aprovisionado             | `devsecops-infra.md`    | `DO-001` a `DO-016` (16)                                                   |
| Logging, privacidad y QA                            | `main`    | Bitácora, PII, datos sensibles, pruebas de seguridad                                                  | `logging-privacy-qa.md` | `LG-001` a `LG-011` (11), `PV-001` a `PV-007` (7), `QA-001` a `QA-002` (2) |
| Authorization, lógica de negocio y datos            | `develop` | Evidencias, planes de condonación, promociones, riesgo, alertas, bienestar, autorreportes, reportes   | `develop-bizlogic.md`   | `DV-001` a `DV-023` (23)                                                   |
| Infra, Redis, storage, reportes, mail, dependencias | `develop` | Redis, almacenamiento de evidencias, exportes, health, compose, Dockerfile, CI, `npm audit`           | `develop-infra.md`      | `DX-001` a `DX-017` (17)                                                   |
| Privacidad, logging y QA                            | `develop` | Datos sensibles de bienestar, bitácora, consentimiento, retención, matriz de acceso                   | `develop-privacy.md`    | `DP-001` a `DP-017` (17)                                                   |

Total de identificadores en los borradores: 160. **No son 160 hallazgos únicos**: hay solapes deliberados (por ejemplo, la falta de límite de login aparece como `ID-001`, `API-001`, `LG-011` y `DO-007`; el cambio de correo por el operador aparece como `ID-003`, `BL-004` y `DV-003`; la auditoría fail-open de `/users` como `ID-014`, `DB-004`, `LG-001`). La deduplicación y el mapeo a `F-xxx` son responsabilidad del consolidador.

Discrepancias internas detectadas en los borradores (a resolver por el consolidador, no se corrigen aquí):

- `logging-privacy-qa.md`: el encabezado resume "P2: 5, P3: 8, P4: 4 (17)", pero el cuerpo enumera 20 identificadores (11 LG, 7 PV, 2 QA).
- `develop-privacy.md`: el encabezado indica "P2: 6, P3: 8, P4: 3 (17)", pero la severidad de los 17 `DP-` del cuerpo suma P2 = 5, P3 = 9, P4 = 3.
- `identity.md` y `api.md` difieren en la severidad de la ausencia de límite de login (ID-001 = P1; API-001 = P2); `devsecops-infra.md` (DO-007) lo trata como P2 y `logging-privacy-qa.md` (LG-011) como P2 potencial.
- `api.md` cuenta 53 operaciones; el OpenAPI de `main` contiene 54 (incluye `/health`).

Los agentes de `main` auditaron `4c8631c`; los de `develop` auditaron `f967dee` y reevaluaron el estado en `develop` de los hallazgos de `main` (tablas "Estado de los hallazgos de main en develop" y "Reevaluación" de `develop-infra.md` y `develop-privacy.md`).

## 4. Herramientas

### 4.1 Realmente usadas

| Herramienta                                                                    | Versión                                                               | Para qué                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Git                                                                            | 2.52.0.windows.1                                                      | `git ls-tree`, `git show`, `git diff main origin/develop -- <ruta>`, `git rev-list`, `git log`, `git archive`; análisis del historial de todas las ramas (295 commits)                                                              |
| GitHub CLI (`gh`)                                                              | 2.83.1                                                                | `gh run list` (estado de los workflows), `gh api` sobre protección de rama, rulesets y alertas de Dependabot. Sesión sin permisos de administrador                                                                                  |
| Node.js                                                                        | v22.20.0                                                              | Ejecución del PoC de DX-002 y de scripts de análisis (extracción de rutas de los controladores, análisis de `package-lock.json`, conteo de operaciones del OpenAPI)                                                                 |
| npm                                                                            | 11.4.2                                                                | `npm audit` y `npm audit --omit=dev` sobre el lockfile de `main` y de `develop`, sin `audit fix`. Usa la base de avisos remota de npm en el momento de la ejecución                                                                 |
| fflate                                                                         | 0.8.4 (instalado solo en `scratchpad\poc-pdf`, fuera del repositorio) | PoC de DX-002 contra la función real `checkPdf`                                                                                                                                                                                     |
| Búsqueda por patrón (ripgrep, mediante la herramienta de búsqueda del entorno) | versión no registrada                                                 | Búsqueda de patrones de seguridad (`Prisma.raw`, `$queryRawUnsafe`, `fetch`, `child_process`, `redirect`, etc.) y escaneo por expresiones regulares del historial en busca de secretos (claves AWS, `ghp_`, `xox`, claves privadas) |
| Utilidades de shell (`wc`, `cat`, `grep`, `sed`, `diff`)                       | las del entorno Git Bash                                              | Conteo de líneas y comparaciones de archivos                                                                                                                                                                                        |

Resultados de `npm audit` registrados por el agente DevSecOps:

| Rama      | Comando                | Total | Critical | High | Moderate | Low |
| --------- | ---------------------- | ----- | -------- | ---- | -------- | --- |
| `main`    | `npm audit --omit=dev` | 6     | 0        | 2    | 4        | 0   |
| `main`    | `npm audit` (completo) | 16    | 0        | 4    | 9        | 3   |
| `develop` | `npm audit --omit=dev` | 2     | 0        | 2    | 0        | 0   |
| `develop` | `npm audit` (completo) | 2     | 0        | 2    | 0        | 0   |

Los 2 avisos high de `develop` son `prisma` (directo) y `mysql2` (GHSA-f763-mv98-7rv9, inyección SQL bajo `NO_BACKSLASH_ESCAPES` de MySQL), considerados No aplicables al uso real (PostgreSQL) por el agente; el arreglo sugerido por npm es un downgrade de `prisma`, no aceptable. Los datos crudos están en los JSON del directorio de trabajo de la sesión, no en el repositorio.

### 4.2 No ejecutadas, con motivo

| Herramienta o prueba                                                                    | Motivo                                                                                                       |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Gitleaks                                                                                | No instalado. El historial se revisó solo con expresiones regulares: cobertura no equivalente (DO-013)       |
| Trivy (filesystem e imagen)                                                             | No instalado y el daemon de Docker estaba apagado                                                            |
| Construcción de la imagen Docker (`docker build`)                                       | Daemon apagado; la imagen de `runtime` no se construyó ni se inspeccionó                                     |
| CodeQL, SonarQube, ESLint, oxlint, `tsc`, knip, cspell                                  | No ejecutados localmente (sin `node_modules`); sus workflows existen pero no corren por facturación (DO-001) |
| Suites unitarias, e2e e integración (vitest, supertest, Testcontainers)                 | Sin `node_modules` y sin Docker                                                                              |
| OpenSSF Scorecard, `docker-bench-security`, `pgaudit`, `EXPLAIN` sobre una BD real      | No disponibles o sin BD real                                                                                 |
| DAST (ZAP, Burp), fuzzing, pruebas de carga, medición del coste del hash de contraseñas | Fuera del diseño estático; la magnitud de DoS en ID-001/API-001 no se midió                                  |
| Generación de SBOM, firma y verificación de procedencia                                 | No forman parte de la evaluación; se señala su ausencia (DO-012)                                             |
| Comprobación de licencias                                                               | No realizada                                                                                                 |
| Verificación en línea de Ley 1581 y Decreto 1377                                        | Fuentes oficiales inaccesibles                                                                               |

## 5. Definiciones

### 5.1 Estados de un hallazgo

| Estado                    | Definición                                                                                                                                                                             |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Confirmado**            | La condición se observa directamente en el código, la configuración, el historial o la salida de una herramienta del commit auditado. No implica que haya sido explotada               |
| **Potencial**             | La condición solo resulta explotable si se cumple algo que no se pudo verificar: comportamiento de una librería no leída, despliegue real, concurrencia o decisión funcional pendiente |
| **Mitigado**              | Existe un control efectivo que reduce o elimina el riesgo, con evidencia. Se usa también para el estado en `develop` de hallazgos de `main`                                            |
| **Mitigado parcialmente** | El control cubre solo una parte de las rutas o de los casos (por ejemplo, F-013: el reset revoca sesiones, `change-password` no). Cuenta como abierto en los totales de develop        |
| **No verificado**         | No se pudo comprobar ni a favor ni en contra (por ejemplo, producción, protección de ramas, TLS, permisos reales de BD). No debe leerse como ausencia del problema                     |
| **No aplicable**          | El control o el riesgo no corresponde al sistema (por ejemplo, el aviso de `mysql2` sin uso de MySQL; módulos sin API)                                                                 |

Términos usados por los agentes que se normalizan así: "Persiste" = el hallazgo de `main` sigue presente en `develop`; "Parcial" = mitigado solo en una parte de las rutas o con ventanas residuales; "Resuelto" = mitigado con evidencia.

### 5.2 Severidad (escala P0 a P4 usada por los agentes)

| Nivel | Significado                                                                                  | Equivalencia cualitativa orientativa con CVSS v4.0 (no calculada) |
| ----- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| P0    | Crítico: explotación directa con compromiso grave sin condiciones; requiere acción inmediata | Crítica (9.0 a 10.0)                                              |
| P1    | Alto: impacto grave o ausencia de un control de seguridad fundamental                        | Alta (7.0 a 8.9)                                                  |
| P2    | Medio-alto o medio: debilidad significativa con condiciones o impacto acotado                | Media a alta (4.0 a 8.9, según contexto)                          |
| P3    | Bajo-medio: defensa en profundidad, impacto limitado o explotación improbable                | Baja a media (0.1 a 6.9)                                          |
| P4    | Informativo o de endurecimiento                                                              | Informativa o baja                                                |

Importante: los agentes no usan exactamente el mismo criterio de borde entre P2 y P3 (por ejemplo, la falta de límite de login es P1 para Identity y P2 para API). La severidad final la fija el consolidador. En esta auditoría ningún agente reportó P0.

### 5.3 Estado de cumplimiento en la matriz ASVS

Cumple, Parcial, No cumple, No verificado y N/A. Definiciones en [asvs-compliance-matrix.md](asvs-compliance-matrix.md). Un "Cumple" significa que la evidencia estática del commit auditado satisface el requisito, no que esté certificado.

### 5.4 Probabilidad e impacto del modelo de amenazas

Cualitativos (Baja, Media, Alta), asignados por el redactor a partir de las condiciones descritas en cada hallazgo. No son probabilidades estadísticas ni se apoyan en datos de incidentes.

## 6. Criterios de redacción de esta documentación

- Cada afirmación se remite a un ID de hallazgo o a un archivo del repositorio.
- No se emiten porcentajes de cobertura ni conteos que no tengan denominador explicado.
- CVSS v4.0: no se calculó. En general el vector depende de la topología de despliegue (Dokploy/Traefik) y de comportamientos de librerías no verificados en ejecución; los hallazgos en los que ese motivo no aplica (F-001, F-002, F-005, F-060, F-061 y F-065) explican su razón de forma específica en su ficha.
- Lo no leído o no ejecutado se declara; "sin hallazgos" en un área solo significa que no se encontró nada dentro de lo realmente leído.

## 7. Revisión independiente

**Fecha:** 2026-12-21. **Revisor:** independiente, de solo lectura; base `main` `4c8631c` y `develop` `f967dee` (copia exportada de develop). Evidencia estática: no se ejecutó la aplicación ni sus pruebas.

**Qué se verificó:**

- Consistencia mecánica por script: 62 archivos de hallazgos (carpeta = severidad), conteos por severidad y estado, fases y tipos de la hoja de ruta, las 62 filas del registro de riesgos contra cada archivo, mapeo de los 160 identificadores originales, 693 enlaces relativos, 134 operaciones HTTP contra la matriz de endpoints, 153 citas `archivo:línea` extraíbles y 108 filas de la matriz ASVS.
- Contraste con el código de develop de todos los P1 y P2 y de una muestra de 20 P3, incluido el estado de los hallazgos "Mitigado" (F-006, F-007, F-013).
- Reproducciones: bypass del filtro de DOCX y regex del filtro de PDF a nivel de expresión regular con copias literales (no con fflate); re-ejecución de `npm audit --package-lock-only` sobre develop y de `gh run list`.
- Barrido de secretos y datos personales: sin hallazgos (solo los correos reservados de ejemplo del seed, sin contraseñas).

**Resultado:** conteos, mapeos y enlaces sin discrepancias; ningún falso positivo total. Un falso positivo parcial (F-045), dos textos imprecisos (F-019, F-028), un hallazgo sobrestimado (F-052), un estado a subir (F-037) y 11 citas con línea errónea. F-007 confirmado como Mitigado en código; F-013 solo parcialmente. Hallazgos nuevos N-1 a N-10, con cobertura que faltaba en promotions, condonation-plans y los filtros de contenido.

**Correcciones aplicadas a esta documentación:**

| Tema                    | Corrección                                                                                                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-013                   | Estado "Mitigado parcialmente (solo reset)" (el `change-password` no revoca y no hay prueba); pasa a Fase 1; cita corregida                                           |
| F-019                   | En develop `NODE_ENV` tiene enum; solo su ausencia es fail-open; título, reproducción y criterio corregidos                                                           |
| F-028                   | Solo ADMIN tiene `AUDIT_LOG_VIEW`; se retira "y a operadores"                                                                                                         |
| F-045                   | Falso positivo parcial: el DAO revalida rol e IES al descargar; se retira la afirmación de 24 h con cambio de IES y se corrige el título                              |
| F-052                   | Reducido a P4 y reformulado (el `epoch` global invalida las demás réplicas; la ventana solo existe en una partición con Redis)                                        |
| F-004, F-022, F-041     | Reducidos a P3 (F-041: decisión de negocio pendiente; sale de la Fase 0)                                                                                              |
| F-002                   | Etiquetado "P1 provisional (asumido)": No verificado, se cuenta como P1 abierto                                                                                       |
| F-037                   | En develop pasa de No verificado a Confirmado                                                                                                                         |
| F-046                   | Ampliado a PDF y DOCX (N-1: DOCX eludible y segundo bypass de PDF con `stream` + espacio); no se creó un hallazgo duplicado                                           |
| F-031, F-042, F-033     | Aceptación escrita del riesgo explícita (F-031, F-042); F-033 dividido (volumen/BD y backups en Fase 0; cifrado de campo en Fase 2/3)                                 |
| Citas                   | Las 11 citas fuera de rango se contrastaron con develop y se corrigieron (F-013, F-019, F-021, F-023, F-044, F-045, F-047, F-048, F-049, F-060); además F-014 y F-017 |
| CVSS                    | Se quitó la frase genérica en F-001, F-002, F-005, F-060 y F-061 y se personalizó; nota única en la sección 6                                                         |
| "Único `Prisma.raw`"    | Falso en develop (17 usos en 11 archivos, todos con esquema validado o columnas constantes): README, resumen ejecutivo, ASVS 5.3.4 y api-security.md                  |
| Verificación automática | "Nada de lo que se despliegue hoy..." pasa a "desde el 2026-12-19 ningún cambio ha pasado por verificación automática"                                                |
| Metodología             | Se quita "línea a línea" (contradice las limitaciones); "rol de BD sin superusuario" solo en el Compose de desarrollo                                                 |
| ASVS                    | 9.2.1, 6.1.1 y 3.3.2 pasan a No verificado (coherentes con F-055, F-033 y F-015); 2.2.1 y 3.3.3 alineados con F-007 y F-013; 2.1.x enlazan F-069; 6.4.1 enlaza F-070  |
| Nuevos hallazgos        | F-063 a F-070 (N-2 a N-9); N-4 (F-065) documentado como corregido en la rama local `fix/password-recovery-email`, pendiente de integrar                               |
| Conteos y tablas        | Recalculados por script a partir de los archivos reales: README, resumen ejecutivo, registro de riesgos, findings/README y hoja de ruta                               |
| "No apto"               | Reformulado como postura de entrega y configuración, no como juicio de que el código sea inseguro; ningún P1 es una vulnerabilidad de la aplicación en sí             |
| N-10                    | [reconciliacion-develop.md](reconciliacion-develop.md): relación con la auditoría previa del equipo y hallazgos nuevos de esta versión                                |

**Pendiente tras la revisión:** que un administrador verifique F-002 (protección de ramas) y que el equipo valide la lista de hallazgos nuevos de [reconciliacion-develop.md](reconciliacion-develop.md).
