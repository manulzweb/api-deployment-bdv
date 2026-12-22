# DevSecOps

> **CONFIDENCIAL.** Documento de una auditoría de seguridad autorizada. Uso restringido al equipo del proyecto y a quienes éste autorice. No contiene secretos ni datos personales. No se imprimió ningún valor de secreto. `gitleaks` no estaba instalado y el daemon de Docker estaba apagado (sin Trivy local ni construcción de imagen).
>
> Versiones: `main` @ `4c8631c`, `origin/develop` @ `f967dee`. Estados: Confirmado, Potencial, Mitigado, No verificado, No aplicable.

## 1. Herramientas configuradas frente a efectivas

| Herramienta                                                                                                                | Cuándo corre (configuración)                                    | Bloquea                                                           | Efectiva hoy                  |
| -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------- |
| CodeQL (`security-extended`, `build-mode none`)                                                                            | PR y push a main/develop, semanal                               | El job falla si hay hallazgos; bloquea solo si es check requerido | **No** (DO-001)               |
| Gitleaks v8.24.3 (contenedor, historial completo, `--redact`)                                                              | PR, push, semanal                                               | `exit 1`; solo bloquea si es check requerido                      | **No**                        |
| Trivy fs e imagen (HIGH/CRITICAL, `exit-code 1`)                                                                           | PR, push, semanal                                               | Igual                                                             | **No**                        |
| SonarQube Community                                                                                                        | Solo `push` a develop; la acción de quality gate está comentada | **Nunca**                                                         | **No**                        |
| Quality Gate (lint, tipos, knip, ortografía, pruebas unitarias/integración/e2e con Testcontainers, build, diff de OpenAPI) | PR a main/develop y push a develop                              | Sí, si es requerido                                               | **No**                        |
| Validación de commits y ramas (commitlint)                                                                                 | PR                                                              | Sí, si es requerido                                               | **No**                        |
| Dependabot / Renovate                                                                                                      | Ausentes                                                        | n/a                                                               | **No** (DO-003)               |
| Husky (lint-staged, commitlint, typecheck en pre-push)                                                                     | Local                                                           | Evitable con `--no-verify`                                        | No es un control de seguridad |
| `npm audit`                                                                                                                | Manual (esta auditoría)                                         | n/a                                                               | Ejecutado una vez             |

## 2. Estado por tema

| ID                      | Tema                                                                                                                                                                                 | Sev.    | `main`                                                                                      | `develop`                                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| DO-001                  | CI/CD completo inoperante: 33 de los últimos 40 runs en fallo; los jobs no arrancan (0 pasos) por "recent account payments have failed or your spending limit needs to be increased" | P1      | **Confirmado**                                                                              | **Persistente** (`git diff main origin/develop -- .github` vacío; `tasks.md` H-08 "depende del administrador") |
| DO-002                  | Protección de ramas y CODEOWNERS no exigibles ni verificados; hay merges a main (PR #67 a #71) con checks en rojo; CODEOWNERS no cubre `app/src`, `Dockerfile`, `compose`, `prisma/` | P1      | **No verificado** / Potencial (`gh api` 404 y 403 por falta de permisos; plan sin rulesets) | **Persistente** (CODEOWNERS idéntico)                                                                          |
| DO-003                  | Sin Dependabot/Renovate; alertas de Dependabot deshabilitadas                                                                                                                        | P2      | **Confirmado**                                                                              | **Persistente**                                                                                                |
| DO-004                  | Actions por tag mutable (`actions/checkout@v5`, `setup-node@v4`, `codeql-action@v4`) y gitleaks sin digest; `trivy-action` y `sonarqube-scan-action` sí por SHA                      | P2      | **Confirmado**                                                                              | **Persistente**                                                                                                |
| DO-011                  | Calidad: Sonar no bloquea, CodeQL no sube a Code Scanning (repo privado sin GHAS), faltan `timeout-minutes`                                                                          | P3      | **Confirmado**                                                                              | **Persistente**                                                                                                |
| DO-012                  | Sin SBOM, firma, provenance ni publicación de imagen; protección de tags `v*` No verificada                                                                                          | P3      | **Confirmado**                                                                              | **Persistente**                                                                                                |
| DO-013                  | Valores de ejemplo históricos en `.env.example` (ramas anteriores); `.gitignore` no cubre `.env.production`/`.env.staging`; sin gitleaks local                                       | P3      | `main` limpio; historial Potencial (revisado solo con regex sobre 295 commits)              | **Mitigado parcial**                                                                                           |
| DO-015                  | `SECURITY.md` sin canal de reporte y con enlace relativo roto; afirma controles que hoy no corren                                                                                    | P4      | **Confirmado**                                                                              | **Persistente**                                                                                                |
| DO-016                  | Scripts de instalación (`postinstall` de Prisma, `@scarf/scarf`); `allowScripts` no es un control nativo de npm 11.4.2 (verificar)                                                   | P4      | **Confirmado**                                                                              | No verificado                                                                                                  |
| DO-005 a DO-010, DO-014 | Entorno, proxy, roles de BD, Dockerfile, compose                                                                                                                                     | P2 a P4 | Ver `infrastructure-security.md`                                                            | Ver `infrastructure-security.md`                                                                               |
| QA-001 / QA-002         | `AuditInterceptor` y `GET /audit-entries` sin pruebas; brechas de pruebas de seguridad                                                                                               | P2 / P3 | **Confirmado**                                                                              | **Persiste** (QA-001) / **Parcial** (QA-002)                                                                   |

## 3. Buenos controles verificados en los workflows

- `permissions: contents: read` por defecto; escritura solo en el job de release.
- Sin `pull_request_target`; título, cuerpo y ramas del PR se pasan por `env:` (sin inyección de `${{ github.event.* }}` en scripts).
- Secretos de CI limitados a `SONAR_TOKEN`/`SONAR_HOST_URL`, usados en push a develop (no expuestos a PR de forks; forks deshabilitados).
- `persist-credentials: false` en varios checkouts; `concurrency` configurado; `.gitleaksignore` con 9 huellas descritas como falsos positivos (rutas de ejemplos y pruebas; no verificables sin `gitleaks` local).
- Lockfile v3 con `integrity`, todas las URLs del registro npm (sin git ni tarball externos), `npm ci`.

## 4. Impacto de DO-001 y DO-002 combinados

Ningún control automático corre, y el código llega a `main` sin verificación (se fusionaron PR #67 a #71 con checks en rojo). El archivo `SECURITY.md` afirma que cada PR pasa por Gitleaks, Trivy y CodeQL: **hoy no es cierto**. Mientras el estado de facturación no se corrija y la protección de rama no sea verificable, todos los demás controles configurados deben considerarse **configurados pero no efectivos**.

## 5. Acciones recomendadas (orden)

1. Restaurar la facturación y alertar cuando los checks no arranquen; ejecutar el pipeline completo sobre un commit actual de `main` y revisar retroactivamente lo fusionado desde 2026-12-19.
2. Habilitar protección de ramas (plan que lo permita o repositorio público): PR obligatorio, 1 a 2 aprobaciones, code owners, checks requeridos (`Quality Gate`, `Gitleaks`, `CodeQL Analysis`), sin force-push, incluir administradores; ampliar CODEOWNERS a `app/src/modules/auth`, `prisma/`, `Dockerfile`, `docker-compose.yml` y `.github/**`.
3. Dependabot (npm en `/app`, github-actions en `/`, docker en `/app`) con agrupación de minor/patch; fijar Actions por SHA con comentario de versión.
4. Sonar en PR o retirarlo; `timeout-minutes`; `npm audit --omit=dev --audit-level=high` con lista de excepciones fechadas.
5. SBOM (`npm sbom` o syft) adjunto al release; build de imagen con digest, firma y provenance.
6. Completar `SECURITY.md` (canal privado) y corregir el enlace.

## 6. No verificado

Configuración de rama y de tags en GitHub, secretos y ajustes de Actions de la organización, políticas de Dokploy, y la eficacia real de Gitleaks/Trivy/CodeQL (no pudieron ejecutarse). Detalle de dependencias en `supply-chain-security.md`.
