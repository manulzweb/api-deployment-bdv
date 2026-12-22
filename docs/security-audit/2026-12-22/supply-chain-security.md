# Seguridad de la cadena de suministro

> **CONFIDENCIAL.** Documento de una auditoría de seguridad autorizada. Uso restringido al equipo del proyecto y a quienes éste autorice. No contiene secretos ni datos personales.
>
> Versiones: `main` @ `4c8631c`, `origin/develop` @ `f967dee`. Entorno de la revisión: Node v22.20.0, npm 11.4.2, base de advisories remota de npm; `node_modules` no instalado localmente; Docker apagado (sin Trivy ni construcción de imagen); `gitleaks` ausente. Estados: Confirmado, Potencial, Mitigado, No verificado, No aplicable.

## 1. `npm audit` y aplicabilidad

Resultados (sin ejecutar `audit fix`):

| Alcance                | main                                           | develop                                                    |
| ---------------------- | ---------------------------------------------- | ---------------------------------------------------------- |
| `npm audit` completo   | 16 (0 críticas, 4 altas, 9 moderadas, 3 bajas) | 2 altas, 0 moderadas, 0 bajas (`--package-lock-only`)      |
| `npm audit --omit=dev` | 6 (0 críticas, 2 altas, 4 moderadas)           | Las 2 altas corresponden a `prisma` y `mysql2` (ver abajo) |

| Paquete                                                                                                                | Severidad   | Alcance                                        | ¿Aplica al proyecto?                                                                                                                                                      | Estado `main`                                          | Estado `develop`                                    |
| ---------------------------------------------------------------------------------------------------------------------- | ----------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------- |
| `mysql2` <= 3.24.6 (GHSA-f763-mv98-7rv9, inyección SQL bajo `NO_BACKSLASH_ESCAPES` de MySQL) y `prisma` (por `mysql2`) | Alta        | "prod" en el lockfile (dependencia transitiva) | **No aplicable en la práctica**: el proyecto usa PostgreSQL (`@prisma/adapter-pg`, `pg`); el arreglo propuesto por npm es una degradación a `prisma@6.19.3`, no aceptable | **Confirmado** (presente); explotabilidad No aplicable | **Persiste** (2 altas), explotabilidad No aplicable |
| `fflate` 0.8.2 (GHSA-px8p-9vwx-vf98, bucle infinito en `unzipSync` con ZIP64 malformado)                               | Moderada    | Directa, versión exacta                        | **Potencial**: el código usa la API de streaming `Unzip` con límites de tamaño y entradas; no se verificó si el bucle afecta también a `Unzip`                            | **Confirmado** (versión afectada)                      | **Mitigado**: 0.8.4                                 |
| `@nestjs-modules/mailer` vía `glob` 9 a 14.0.5 y `minimatch` 7 a 11.0.9 (DoS por patrones)                             | Moderada    | Directa                                        | Bajo: no hay entrada de usuario en los patrones                                                                                                                           | **Confirmado**                                         | **Mitigado** con `overrides`                        |
| `undici` <= 6.29, `tmp` <= 0.2.5, `testcontainers`, `archiver`, `zip-stream`, `inquirer`, `@nestjs/cli`                | Alta a baja | Solo desarrollo y CI (no llegan al runtime)    | **No aplicable** al artefacto de producción                                                                                                                               | **Confirmado** (solo CI)                               | **Mitigado** (overrides)                            |

La imagen `runtime` instala `prisma` y `mysql2` porque el lockfile los marca como dependencias de producción (par de `better-auth`/`@prisma/client`): amplía la superficie y puede mantener rojo a Trivy con `ignore-unfixed: false`. Remediación: documentar la excepción con ID del advisory, fecha y caducidad; evitar instalarlos en runtime si no se usan.

## 2. Estado por tema

| ID      | Tema                                                                                                                                                      | Sev. | `main`                                | `develop`                            |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ------------------------------------- | ------------------------------------ |
| DO-009  | Dependencias con vulnerabilidades conocidas                                                                                                               | P3   | **Confirmado** (16 / 6 en producción) | **Mitigado** (2 altas no aplicables) |
| DO-003  | Sin Dependabot/Renovate; alertas deshabilitadas                                                                                                           | P2   | **Confirmado**                        | **Persistente**                      |
| DO-004  | Actions y contenedores de CI sin SHA/digest                                                                                                               | P2   | **Confirmado**                        | **Persistente**                      |
| DO-010  | Imágenes base sin digest (`node:22-alpine`, `postgres:16-alpine`, `redis:7-alpine`), `apk upgrade` no reproducible                                        | P3   | **Confirmado**                        | **Persiste**                         |
| DO-012  | Sin SBOM, firma ni provenance                                                                                                                             | P3   | **Confirmado**                        | **Persistente**                      |
| DO-016  | Scripts de instalación: `postinstall` (`prisma generate`), `@scarf/scarf` (telemetría), `cpu-features`, `ssh2`; `allowScripts` no es nativo de npm 11.4.2 | P4   | **Confirmado**                        | No verificado                        |
| API-017 | `@fastify/static` sin uso en una aplicación Express                                                                                                       | P4   | **Confirmado**                        | No verificado                        |
| DX-003  | ClamAV retirado (commit `83cf1be`); comentario obsoleto en `config/file-storage.ts`                                                                       | P3   | No aplicable                          | **Confirmado**                       |

## 3. Controles buenos

- `package-lock.json` v3 con `integrity` en todos los paquetes y URLs solo del registro npm (sin git ni tarball externo); `npm ci` en CI; el `Dockerfile` usa `--ignore-scripts`.
- Rangos con `^` más lockfile y `npm ci`: reproducible.
- `develop`: `overrides` para `glob`, `minimatch`, `tmp` y `undici`; `fflate` actualizado.

## 4. SBOM, pinning y recomendaciones

| Tema                  | Estado                      | Acción                                                                                                             |
| --------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| SBOM (CycloneDX/SPDX) | No existe (DO-012)          | `npm sbom` o `syft` en CI y adjuntarlo al release                                                                  |
| Pinning de Actions    | Tags mutables (DO-004)      | Fijar por SHA con comentario de versión; digest para `gitleaks`                                                    |
| Pinning de imágenes   | Sin digest (DO-010)         | `node:22-alpine@sha256:...`, Postgres y Redis por digest                                                           |
| Dependabot            | Ausente (DO-003)            | `dependabot.yml` para npm, github-actions y docker, semanal, agrupando minor/patch                                 |
| Auditoría en CI       | No corre (DO-001)           | `npm audit --omit=dev --audit-level=high` con lista de excepciones documentadas (ID de advisory, fecha, caducidad) |
| Escaneo de imagen     | Configurado pero inoperante | Reejecutar cuando se restaure el CI; Trivy no se ejecutó localmente                                                |

## 5. No verificado

Resultados de Trivy/Gitleaks (no ejecutados); explotabilidad de `fflate` sobre la API de streaming; contenido real de la imagen `runtime` (no se construyó); procedencia de las acciones de GitHub; la lista de excepciones `.gitleaksignore` (9 huellas) solo se pudo contrastar con las rutas.
