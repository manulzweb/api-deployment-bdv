# Matriz de roles y permisos

> **CONFIDENCIAL: USO INTERNO DEL EQUIPO AUTORIZADO.** Describe quién puede hacer qué y los conflictos de segregación de funciones sin resolver. **No publicar en repositorio público.** No contiene secretos ni datos personales.

Fecha: 2026-12-21. Fuente: `app/src/common/enums/index.ts` (`PERMISSIONS_BY_ROLE`) leído en `main` @ `4c8631c` y en `develop` @ `f967dee`, más las reglas dinámicas de `AccessPolicy`, `ScopeService` y los servicios de dominio. Matriz por endpoint: [endpoint-security-matrix.md](endpoint-security-matrix.md).

## 1. Roles

| Rol            | Descripción                                                                          | Alcance de datos                                                                                                             | Cómo se crea                                                                                                                                                                                                                                     | Autenticación                         |
| -------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| `ADMIN`        | Personal de la Secretaría. Administra usuarios, IES, periodos, modelos, aprobaciones | `GLOBAL`                                                                                                                     | Solo otro ADMIN, vía `POST /users`; no existe registro público (`disableSignUp: true`). El primer ADMIN solo se crea con el seed en desarrollo y pruebas; el procedimiento de arranque en producción no está documentado (ID-015, No verificado) | Correo y contraseña; sin MFA (ID-004) |
| `SUPERVISOR`   | Personal de la Secretaría que supervisa el programa                                  | `GLOBAL` (solo lectura de beneficiarios; aprueba planes; exporta)                                                            | `POST /users` por un ADMIN                                                                                                                                                                                                                       | Igual                                 |
| `IES_OPERATOR` | Personal de una IES                                                                  | Su IES (obligatoria; sin IES, la autenticación responde 401, fail-closed)                                                    | `POST /users` por un ADMIN con una IES activa y utilizable                                                                                                                                                                                       | Igual                                 |
| `STUDENT`      | Becario                                                                              | Su `studentId` y su IES (obligatorios; sin ficha, 401). En `develop`, `canAccessStudent` exige también la IES del estudiante | Se crea junto con el beneficiario; no es editable por `/users`                                                                                                                                                                                   | Igual; invitación de 48 h por correo  |

El rol, el estado, la IES y el `studentId` **se leen de la base de datos en cada petición**: el JWT no los lleva. Un cambio de rol o de IES es efectivo de inmediato en `main`; en `develop` puede tardar hasta 5 minutos en el caso degradado de la caché Redis (DX-009, DV-020). Una cuenta con estado distinto de `ACTIVE` no puede iniciar sesión ni usar un JWT vigente; desactivarla borra sus sesiones.

Una IES inactiva **no** afecta a sus usuarios ni a sus estudiantes (ID-009, BL-007): conservan acceso con su alcance de IES.

## 2. Matriz de permisos en `main`

X = el rol tiene el permiso. Fuente: `PERMISSIONS_BY_ROLE` de `main`.

| Permiso                       | ADMIN | SUPERVISOR | IES_OPERATOR              | STUDENT |
| ----------------------------- | ----- | ---------- | ------------------------- | ------- |
| `ies:configure`               | X     |            |                           |         |
| `grading-model:configure`     | X     |            | X (solo si su IES delega) |         |
| `students:view`               | X     | X          | X                         |         |
| `students:manage`             | X     |            | X                         |         |
| `tracking-record:create`      |       |            | X                         |         |
| `tracking-record:review`      | X     |            |                           |         |
| `period-closure:request`      |       |            | X                         |         |
| `period-closure:approve`      | X     |            |                           |         |
| `period:reopen`               | X     |            |                           |         |
| `promotion:run`               | X     |            | X                         |         |
| `promotion:approve-exception` | X     |            |                           |         |
| `self-report:fill`            |       |            |                           | X       |
| `plan:edit`                   |       |            | X                         |         |
| `plan:activities:record`      |       |            |                           | X       |
| `plan:approve`                | X     | X          |                           |         |
| `evidence:upload`             | X     |            | X                         | X       |
| `reports:view`                | X     | X          | X                         | X       |
| `export`                      | X     | X          | X                         |         |
| `audit-log:view`              | X     |            |                           |         |
| `users:manage`                | X     |            |                           |         |

Total en `main`: 20 permisos. De ellos, los que hoy tienen endpoints son `ies:configure`, `grading-model:configure`, `students:view`, `students:manage`, `period-closure:*`, `period:reopen`, `audit-log:view` y `users:manage`; los demás (`tracking-record:*`, `promotion:*`, `self-report:fill`, `plan:*`, `evidence:upload`, `reports:view`, `export`) existen en la matriz pero **no tienen controlador en `main`** (BL-014): sus tablas y triggers están en BD sin API.

## 3. Matriz de permisos en `develop`

| Permiso                       | ADMIN | SUPERVISOR | IES_OPERATOR         | STUDENT | Cambio frente a `main`                                                                                     |
| ----------------------------- | ----- | ---------- | -------------------- | ------- | ---------------------------------------------------------------------------------------------------------- |
| `ies:configure`               | X     |            |                      |         | Sin cambio. En `develop` también protege `risk-policies` y la frecuencia de bienestar                      |
| `grading-model:configure`     | X     |            | X (si su IES delega) |         | Sin cambio                                                                                                 |
| `students:view`               | X     | X          | X                    |         | Sin cambio                                                                                                 |
| `students:manage`             | X     |            | X                    |         | Sin cambio. Ahora también protege `alerts/:id/close`, acciones de alerta (escritura) y recálculo de riesgo |
| `benefit:reverse`             | X     | X          |                      |         | **Nuevo**. `PATCH /beneficiaries/:id/status` acepta `students:manage` o `benefit:reverse`                  |
| `tracking-record:create`      |       |            | X                    |         | Sin cambio (ahora con endpoints)                                                                           |
| `tracking-record:review`      | X     |            |                      |         | Sin cambio (ahora con endpoints)                                                                           |
| `period-closure:request`      |       |            | X                    |         | Sin cambio                                                                                                 |
| `period-closure:approve`      | X     |            |                      |         | Sin cambio                                                                                                 |
| `period:reopen`               | X     |            |                      |         | Sin cambio                                                                                                 |
| `promotion:run`               | X     |            | X                    |         | Sin cambio (ahora con endpoints)                                                                           |
| `promotion:approve-exception` | X     |            |                      |         | Sin cambio                                                                                                 |
| `self-report:fill`            |       |            |                      | X       | Sin cambio                                                                                                 |
| `self-report:configure`       | X     |            |                      |         | **Nuevo** (formularios y banco de preguntas)                                                               |
| `plan:edit`                   |       |            | X                    |         | Sin cambio                                                                                                 |
| `plan:activities:record`      |       |            | X                    | X       | **Cambia**: el operador lo obtiene (F9 paso 6: "operador o estudiante")                                    |
| `plan:approve`                | X     | X          |                      |         | Sin cambio. También protege la revisión de evidencias                                                      |
| `evidence:upload`             | X     |            | X                    | X       | Sin cambio. También permite leer evidencias                                                                |
| `reports:view`                | X     | X          | X                    | X       | Sin cambio                                                                                                 |
| `export`                      | X     | X          | X                    |         | Sin cambio                                                                                                 |
| `audit-log:view`              | X     |            |                      |         | Sin cambio                                                                                                 |
| `users:manage`                | X     |            |                      |         | Sin cambio                                                                                                 |
| `wellbeing:view`              | X     |            | X                    |         | **Nuevo**                                                                                                  |
| `wellbeing:record`            |       |            | X                    |         | **Nuevo**                                                                                                  |

Total en `develop`: 24 permisos. El agente de `develop` señala que `reports:view` (que tienen todos, incluido el estudiante) **no** debe alcanzar datos de bienestar por la decisión D-4; se excluye mediante `wellbeing:view`, pero el reporte `RISK` y `risk-explanations` sí exponen dimensiones de bienestar a roles sin `wellbeing:view` (DV-015, DP-005).

## 4. Reglas dinámicas más allá de la matriz estática

| Regla                                                                 | Dónde                                                           | Efecto                                                                                                             | Observaciones                                                     |
| --------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| Alcance por rol (`scopeFor`)                                          | `authenticated-user.service.ts`, `AccessPolicy`, `ScopeService` | ADMIN y SUPERVISOR: global. OPERATOR: su IES. STUDENT: su `studentId` y su IES. Datos inválidos o incompletos: 401 | Fail-closed. Recurso fuera de alcance: 404                        |
| Delegación de modelo de calificación                                  | `AccessPolicy.canConfigureGradingModel`                         | El operador solo configura el modelo de su IES si la IES lo delega                                                 | `main` y `develop`                                                |
| Editor de catálogo de modelos                                         | `assertCatalogEditor`                                           | Crear y publicar modelos del catálogo: solo ADMIN                                                                  | Pese a que el operador tiene el permiso en la matriz              |
| Cierre de condonación                                                 | `PlanWorkflowController.close`                                  | Exige `plan:approve` **y** `role === ADMIN`                                                                        | Supervisor puede aprobar y evaluar, no cerrar                     |
| Transición de estado de beneficiario                                  | `beneficiaries.service.ts:assertStatusTransition` (`develop`)   | Restringe al SUPERVISOR y a la reversión; el resto de transiciones terminales las puede ejecutar el operador       | DV-002, BL-006                                                    |
| Respuestas de autorreporte                                            | `answer-visibility`                                             | Solo ADMIN y el propio estudiante; exporte DETAILED solo ADMIN                                                     | Supervisor y operador ven solo metadatos y tendencia              |
| Alertas y acciones de alerta                                          | `risk` y `alert-actions`                                        | Responsable debe ser un ADMIN activo u operador de la IES                                                          |                                                                   |
| Revisión de periodos por IES                                          | `period-ies.service.ts`                                         | Solicitud: operador de su IES. Aprobación y rechazo: ADMIN. Roles disjuntos, solicitud obligatoria                 | Sin autoaprobación posible                                        |
| Excepciones de promoción                                              | `promotion:approve-exception`                                   | Solo ADMIN, solo `PENDING`, `FOR UPDATE`                                                                           | Resuelto con segregación                                          |
| No cambiar el propio rol ni desactivarse; protección del último ADMIN | `user-rules.ts`, `withAdminsLocked`                             | Evita bloqueo total y autoescalada                                                                                 | Un ADMIN sí puede crear otro ADMIN sin segundo aprobador (ID-011) |
| Estudiantes no editables por `/users`                                 | `users.service.ts`                                              | La cuenta del estudiante se gestiona por beneficiarios                                                             |                                                                   |
| Coherencia rol e IES                                                  | CHECK `user_role_scope_check`                                   | ADMIN y SUPERVISOR sin IES; OPERATOR con IES                                                                       |                                                                   |

## 5. Acceso a datos sensibles por rol (`develop`)

Según `develop-privacy.md`, derivado del código. "su IES" = alcance de IES del operador; "propio" = el propio estudiante.

| Recurso                                               | ADMIN                  | SUPERVISOR          | IES_OPERATOR                                                     | STUDENT                     |
| ----------------------------------------------------- | ---------------------- | ------------------- | ---------------------------------------------------------------- | --------------------------- |
| Indicadores de bienestar (valor y notas)              | Ver                    | 403                 | Ver y registrar (su IES)                                         | 403                         |
| Frecuencia de bienestar                               | Ver y configurar       | 403                 | Ver                                                              | 403                         |
| Nivel de riesgo por dimensión (incluye `WELLBEING`)   | Sí, con `appliedRules` | Sí, sin reglas      | Sí, sin reglas                                                   | Sí, propio, sin reglas      |
| `risk-explanations` (valores `actual` de indicadores) | Sí                     | **Sí (DP-005)**     | Sí                                                               | 403                         |
| Autorreporte: metadatos y tendencia                   | Sí                     | Sí                  | Sí                                                               | Propio                      |
| Autorreporte: respuestas y puntajes                   | Respuestas y puntajes  | No                  | No                                                               | Propias, sin puntajes       |
| Exporte de autorreportes `DETAILED`                   | Sí                     | 403                 | 403                                                              | n/a                         |
| Exporte `SUMMARY` y `report-exports`                  | Sí                     | Sí                  | Sí (su IES)                                                      | 403                         |
| Alertas y acciones (texto libre)                      | Sí                     | Lectura             | Sí, gestiona                                                     | 403                         |
| Evidencias (listar y descargar)                       | Sí                     | Sí (`plan:approve`) | Sí                                                               | Propias                     |
| Ficha de seguimiento (observaciones)                  | Sí                     | Sí                  | Sí                                                               | Propia                      |
| Beneficiarios con PII completa                        | Sí                     | Sí                  | Su IES                                                           | Lista vacía; detalle propio |
| Dashboard agregado                                    | Sí                     | Sí                  | Su IES                                                           | Propio                      |
| `audit-entries`                                       | Sí                     | No                  | No (aunque el servicio restringe a su IES si tuviera el permiso) | No                          |

## 6. Conflictos de segregación de funciones

| ID de hallazgo         | Conflicto                                                                                                                                    | Rol(es)                    | Rama                                                                              | Resultado                                                         |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| ID-011                 | Un ADMIN crea o asciende a otro ADMIN sin segundo aprobador                                                                                  | ADMIN                      | Ambas                                                                             | Potencial: persistencia de un ADMIN comprometido                  |
| DV-016                 | Una sola cuenta ADMIN puede subir una evidencia, aceptarla, aprobar el plan, evaluarlo y cerrar la condonación                               | ADMIN                      | `develop`                                                                         | Confirmado: sin cuatro ojos                                       |
| DV-002, BL-006         | El operador de la IES (parte interesada) gradúa, retira o quita el beneficio sin la regla de promoción ni aprobación de Secretaría           | OPER.                      | Ambas (en `main` por `students:manage`; en `develop` con restricciones parciales) | Confirmado en `develop`; Potencial en `main`                      |
| DV-006                 | El operador propone, ajusta y ejecuta promociones; solo la excepción exige ADMIN                                                             | OPER.                      | `develop`                                                                         | Confirmado, regla por confirmar                                   |
| DV-013                 | El operador cierra alertas de riesgo alto con motivo libre y evita su reemisión                                                              | OPER.                      | `develop`                                                                         | Confirmado                                                        |
| DV-001                 | El estudiante registra las horas que habilitan la condonación sin verificación de un tercero                                                 | ESTUD.                     | `develop`                                                                         | Confirmado                                                        |
| DV-011                 | Cualquier operador de la IES corrige indicadores de bienestar sin motivo obligatorio; no hay distinción entre quien registra y quien corrige | OPER.                      | `develop`                                                                         | Confirmado                                                        |
| BL-011                 | Los CHECK de BD no impiden `approved_by_id = registered_by_id` en promociones ni planes                                                      | ADMIN, OPER.               | Solo BD                                                                           | Potencial, prospectivo                                            |
| ID-003, BL-004, DV-003 | El operador cambia el correo de acceso del estudiante y, vía recuperación, obtiene su cuenta                                                 | OPER. (rol bajo) → STUDENT | Ambas                                                                             | Confirmado en el flujo; puede ser riesgo aceptado si se documenta |
| DP-005, DV-015         | El supervisor lee valores o niveles de bienestar contra la decisión D-4                                                                      | SUPERV.                    | `develop`                                                                         | Confirmado                                                        |

## 7. Observaciones sobre la matriz

1. La matriz es **estática** y se evalúa en la capa 5; el alcance se evalúa por servicio en la capa 6. Un permiso `@Can.Anyone()` (cualquier autenticado) depende por completo del alcance del servicio (rutas de lectura de IES, programas, periodos, modelos, dashboard).
2. Los grading models del catálogo (versiones, reglas de riesgo y promoción) son legibles por cualquier autenticado, incluido el estudiante (observación sin ID en `api.md`, P4 Potencial); confirmar que el estudiante puede conocer sus umbrales.
3. Faltan pruebas de aislamiento para cada recurso (`operator-isolation.e2e-spec.ts` cubre IES y periodos en `main`); QA-002.
4. Las transiciones de estado dependen del rol solo parcialmente: en BD no hay triggers de transición (DB-011).
