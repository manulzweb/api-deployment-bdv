# Seguridad de autorización

> **CONFIDENCIAL.** Documento de una auditoría de seguridad autorizada. Uso restringido al equipo del proyecto y a quienes éste autorice. No contiene secretos ni datos personales. Resultado de una revisión estática de solo lectura; no sustituye pruebas dinámicas ni asesoría jurídica.
>
> Versiones: `main` @ `4c8631c`, `origin/develop` @ `f967dee`. Estados: Confirmado, Potencial, Mitigado, No verificado, No aplicable.

## 1. Modelo

Seis capas en cada petición protegida (según el código leído): (1-2) firma y claims del JWT, (3) sesión viva en base de datos, (4) usuario ACTIVE con rol válido, (5) permiso por rol (`@RequirePermission` / `@Can.Anyone()` / `@Public`, denegado por defecto), (6) alcance por IES o estudiante (`AccessPolicy`, `ScopeService`; 404 fuera de alcance). Flujo en `diagrams/authorization-flow.md`.

Roles: ADMIN y SUPERVISOR (alcance GLOBAL), IES_OPERATOR (su IES), STUDENT (su `studentId` y su IES). El rol se lee de la base en cada petición, de modo que un cambio de rol o de IES es efectivo de inmediato en `main`.

Matriz rol → permiso en `main` (fuente: `common/enums/index.ts`):

| Permiso                                                                                                                                 | ADMIN | SUPERVISOR | IES_OPERATOR         | STUDENT |
| --------------------------------------------------------------------------------------------------------------------------------------- | ----- | ---------- | -------------------- | ------- |
| ies:configure, users:manage, audit-log:view, period:reopen, period-closure:approve, tracking-record:review, promotion:approve-exception | X     |            |                      |         |
| grading-model:configure                                                                                                                 | X     |            | X (si la IES delega) |         |
| students:view                                                                                                                           | X     | X          | X                    |         |
| students:manage                                                                                                                         | X     |            | X                    |         |
| tracking-record:create, period-closure:request, plan:edit                                                                               |       |            | X                    |         |
| promotion:run                                                                                                                           | X     |            | X                    |         |
| self-report:fill, plan:activities:record                                                                                                |       |            |                      | X       |
| plan:approve                                                                                                                            | X     | X          |                      |         |
| evidence:upload                                                                                                                         | X     |            | X                    | X       |
| reports:view                                                                                                                            | X     | X          | X                    | X       |
| export                                                                                                                                  | X     | X          | X                    |         |

`develop` añade permisos (por ejemplo `WELLBEING_VIEW`, `WELLBEING_RECORD`, `BENEFIT_REVERSE`, `SELF_REPORT_CONFIGURE`) y módulos nuevos; el inventario de endpoints nuevos está en `docs/security-audit/2026-12-22/api-security.md` (resumen) y en el borrador DV (referencia en `findings/`).

## 2. Estado por tema

| ID                                 | Tema                                                                                                                       | Sev.              | `main`                                                                         | `develop`                                                                                                |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| (control)                          | Denegado por defecto, RBAC estático, 404 fuera de alcance, `scopeFor` exhaustivo, 401 fail-closed si falta IES/estudiante  | n/a               | **Mitigado** (tests e2e `operator-isolation`, `access.policy.spec` por título) | **Mitigado**: `canAccessStudent` ahora exige también la IES del estudiante; cuerpos con `z.strictObject` |
| (control)                          | Sin mass assignment de rol/IES/estado                                                                                      | n/a               | **Mitigado**                                                                   | **Mitigado**; `/update-user` deshabilitado                                                               |
| ID-009 / BL-007                    | Una IES INACTIVE/DRAFT no restringe a sus operadores, sesiones ni altas                                                    | P3                | **Confirmado** (BL-007) / Potencial (ID-009)                                   | No verificado; DV-020 indica que el estado de la IES no pasa por la invalidación de caché                |
| ID-011 / DV-016                    | ADMIN crea ADMIN sin segundo aprobador; concentración de funciones en ADMIN (sube, acepta, aprueba, evalúa y cierra)       | P3                | Potencial                                                                      | **Confirmado** (DV-016)                                                                                  |
| BL-006 / DV-002                    | Un IES_OPERATOR decide BENEFIT_LOST/WITHDRAWN (main) y GRADUATED (develop) sin Secretaría; motivo mínimo de 1 carácter     | P3 / P2           | **Potencial** (BL-006)                                                         | **Confirmado** (DV-002; la regla funcional está por confirmar con producto)                              |
| BL-008                             | BENEFIT_LOST sin salida                                                                                                    | P4                | **Confirmado**                                                                 | **Mitigado**: reversión por ADMIN/SUPERVISOR (`BENEFIT_REVERSE`)                                         |
| DV-006                             | Promociones: el operador propone, ajusta y ejecuta sin segunda firma (excepto la excepción, que sí exige ADMIN)            | P3                | No aplicable (sin API)                                                         | **Confirmado** (regla por confirmar)                                                                     |
| DV-013                             | El operador cierra alertas de riesgo ALTO sin revisión; motivos "de sistema" suplantables                                  | P3                | No aplicable                                                                   | **Confirmado**                                                                                           |
| DV-015 / DP-005                    | El reporte RISK y `risk-explanations` exponen dimensiones de bienestar a SUPERVISOR (contradice D-4 y `specs/security.md`) | P3 / P2           | No aplicable                                                                   | **Confirmado** (DP-005) / Potencial (DV-015)                                                             |
| API-009                            | Oráculo de existencia de beneficiarios (404 distinto)                                                                      | P3                | **Confirmado**                                                                 | No verificado                                                                                            |
| API-010 / BL-005 / PV-001 / DP-011 | Oráculo de existencia de documento y correo entre IES (alta, `import/validate`, hasta 1000 filas)                          | P3 / P3 / P2 / P3 | **Confirmado**                                                                 | **Confirmado**                                                                                           |
| DB-002                             | Aislamiento entre IES solo en la aplicación (sin RLS ni rol por IES)                                                       | P2                | **Potencial**                                                                  | Persistente (no se reportó RLS)                                                                          |
| (nota)                             | Catálogo de modelos de calificación legible por cualquier autenticado, incluido STUDENT                                    | P4                | Potencial (decisión de producto)                                               | Igual                                                                                                    |
| BL-011                             | Segregación de funciones no exigida en BD (promociones, planes)                                                            | P3                | Potencial (prospectivo)                                                        | No verificado                                                                                            |

## 3. Matriz de transiciones y quién puede ejecutarlas

El detalle de máquinas de estado y TOCTOU está en `business-logic-security.md`. Resumen de autorización por transición clave:

| Acción                                       | `main`                                                                        | `develop`                                      |
| -------------------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------- |
| ACTIVE → WITHDRAWN, SUSPENDED → BENEFIT_LOST | IES_OPERATOR y ADMIN (`students:manage`)                                      | Igual; GRADUATED también por operador (DV-002) |
| Cierre global de periodo / reapertura        | Solo ADMIN (`period-closure:approve`, `period:reopen`)                        | Igual                                          |
| Solicitud de cierre por IES / aprobación     | IES_OPERATOR solicita, ADMIN aprueba (roles disjuntos, impide autoaprobación) | Igual                                          |
| Cierre de ficha de seguimiento               | No aplicable (sin API)                                                        | Solo ADMIN (`TRACKING_RECORD_REVIEW`)          |
| Cierre de plan de condonación                | No aplicable                                                                  | Solo ADMIN, con GRADUATED → CONDONED (CAS)     |

## 4. Autoaprobación

- No se puede cambiar el propio rol ni desactivarse (`assertNotSelf`), y el último ADMIN activo está protegido con bloqueo transaccional: efectivo en `main`.
- No hay desactivación automática de la cuenta del estudiante al llegar a un estado terminal (BL-003): ver `business-logic-security.md`.

## 5. No verificado

- Orden real de guards y comportamiento de `Can.Anyone()` (sin `node_modules`).
- BOLA/BFLA detallado de los controladores restantes (IES, programas, periodos, beneficiarios): se revisó el patrón de alcance, no cada ruta en ejecución.
- Cobertura de pruebas de aislamiento: `main` solo prueba IES y periodos en `operator-isolation.e2e-spec.ts`; faltan operador A frente a beneficiarios, programas, dashboard y auditoría de la IES B, y estudiante A frente a estudiante B (QA-002).
