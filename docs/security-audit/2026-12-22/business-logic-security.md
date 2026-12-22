# Seguridad de la lógica de negocio

> **CONFIDENCIAL.** Documento de una auditoría de seguridad autorizada. Uso restringido al equipo del proyecto y a quienes éste autorice. No contiene secretos ni datos personales. Análisis estático de solo lectura. Las reglas funcionales se conocen solo por el diseño funcional y por comentarios del código: los hallazgos marcados "regla por confirmar" requieren confirmación del producto.
>
> Versiones: `main` @ `4c8631c`, `origin/develop` @ `f967dee`. Estados: Confirmado, Potencial, Mitigado, No verificado, No aplicable. Supuesto de concurrencia: READ COMMITTED (por defecto de PostgreSQL; el ejecutor de transacciones no fija otro nivel).

## 1. Máquinas de estado: permitido frente a implementado

Leyenda: OK = permitido en backend; X = rechazado (409); "BD" = si la base de datos lo impide.

### 1.1 Beneficiario

| Desde \ A    | ACTIVE                                                                             | DEFERRED | SUSPENDED | BENEFIT_LOST | WITHDRAWN | GRADUATED | CONDONED                              |
| ------------ | ---------------------------------------------------------------------------------- | -------- | --------- | ------------ | --------- | --------- | ------------------------------------- |
| ACTIVE       | X                                                                                  | OK       | OK        | X            | OK        | OK        | X                                     |
| DEFERRED     | OK                                                                                 | X        | X         | X            | X         | X         | X                                     |
| SUSPENDED    | OK                                                                                 | X        | X         | OK           | X         | X         | X                                     |
| BENEFIT_LOST | X (`main`); OK solo ADMIN/SUPERVISOR vía `BENEFIT_REVERSE` (`develop`) → SUSPENDED | X        | X         | X            | X         | X         | X                                     |
| WITHDRAWN    | X                                                                                  | X        | X         | X            | X         | X         | X                                     |
| GRADUATED    | X                                                                                  | X        | X         | X            | X         | X         | OK (cierre de plan, ADMIN, `develop`) |
| CONDONED     | X                                                                                  | X        | X         | X            | X         | X         | X                                     |

- Coincide con el diseño funcional 5.1, salvo la reversión de BENEFIT_LOST (BL-008: **Confirmado** en `main`, **Mitigado** en `develop`).
- Quién: `main` y `develop` permiten a IES_OPERATOR y ADMIN (`students:manage`) ejecutar las transiciones; `develop` restringe a SUPERVISOR y a la reversión (`assertStatusTransition`).
- Brecha de autorización (BL-006 / DV-002): el operador de la IES, parte interesada, puede llevar a WITHDRAWN y BENEFIT_LOST (`main`) y a GRADUATED (`develop`) sin pasar por el flujo de promoción ni por Secretaría; en `develop` GRADUATED habilita la ruta de condonación. Motivo mínimo de 1 carácter y fecha efectiva libre (`main`).
- BD: sin trigger de transición; `beneficiary_status_history` editable (DB-011). Aplicación: CAS por estado previo y verificación doble (**Mitigado**, probado en `beneficiaries.integration-spec.ts`).
- Efecto en cuentas (BL-003): ninguno; la cuenta del estudiante sigue ACTIVE tras estados terminales. `main` **Confirmado**; `develop`: no se reportó cambio (No verificado). DV-005: en `develop` el plan de condonación tampoco depende del estado del beneficiario (**Confirmado**).

### 1.2 Periodo académico

| Desde \ A | SCHEDULED | OPEN                                                 | CLOSED          |
| --------- | --------- | ---------------------------------------------------- | --------------- |
| SCHEDULED | X         | OK                                                   | X               |
| OPEN      | X         | X                                                    | OK (solo ADMIN) |
| CLOSED    | X         | OK (`reopen`, solo ADMIN, con motivo y plazo futuro) | X               |

BD: sin trigger de transición (DB-011). Backend: lectura previa sin bloqueo (BL-002). Edición de fechas con carrera frente al cierre (BL-012).

### 1.3 Cierre de periodo por IES

| Estado \ Acción | request-closure | close (aprobar) | reject-closure | extend-deadline                   |
| --------------- | --------------- | --------------- | -------------- | --------------------------------- |
| Sin solicitud   | OK              | X (409)         | X              | OK (si el periodo no está CLOSED) |
| Solicitado      | X               | OK              | OK             | OK                                |
| Cerrada         | X               | X               | X              | X                                 |

La reapertura global **no** reabre a las IES que ya cerraron (BL-001, **Confirmado** en `main`; develop: No verificado). Autoaprobación imposible: solicitante IES_OPERATOR, aprobador ADMIN, y la solicitud previa es obligatoria.

### 1.4 Modelo de calificación y asignación

Versión: DRAFT → PUBLISHED (ADMIN; pesos = 100) → ARCHIVED solo por BD; sin endpoint para archivar ni para crear versión nueva sobre una publicada en `main` (en `develop` aparece `POST /grading-model-versions`). Asignación: una fila abierta pasa a cerrada al crear la siguiente (`closeCurrent`); la BD ignora `to_period_id` y el estado de la versión (DB-012) y no impide dos vigentes simultáneas (DB-013).

### 1.5 IES

Todas las transiciones DRAFT/ACTIVE/INACTIVE están permitidas, incluido ACTIVE → DRAFT. INACTIVE no afecta a sus operadores, sesiones ni altas (BL-007 / ID-009).

### 1.6 Plan de condonación (solo develop)

DRAFT → IN_REVIEW (operador) → APPROVED/REJECTED (ADMIN, SUPERVISOR); REJECTED → IN_REVIEW; APPROVED → IN_PROGRESS (primera ejecución, operador o estudiante) → REPORT_SUBMITTED (operador) → COMPLETED/PARTIAL/NOT_COMPLETED (evaluación ADMIN/SUPERVISOR) → cierre (solo ADMIN: horas >= intensidad, una evidencia aceptada, sin pendientes, GRADUATED → CONDONED). Las transiciones usan CAS (**Mitigado**); la edición del contenido y el registro de ejecuciones no (DV-004).

### 1.7 Ficha de seguimiento, promociones, evidencias, alertas, exportes (solo develop)

Las transiciones están en el borrador DV, sección 5. Todas usan tabla de transiciones y CAS o `FOR UPDATE` (**Mitigado**), con excepciones documentadas en la tabla siguiente.

## 2. Estado por tema

| ID                              | Tema                                                                                                                                   | Sev.    | `main`                                            | `develop`                            |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------- | ------------------------------------------------- | ------------------------------------ |
| BL-001                          | Reapertura global sin reabrir las IES cerradas (callejón sin salida; remedio solo con SQL privilegiado)                                | P3      | **Confirmado**                                    | No verificado                        |
| BL-002                          | Transiciones leer-luego-escribir sin CAS ni bloqueo (periodo, cierre por IES, publicación): doble apertura duplica evento y correos    | P3      | **Potencial** (TOCTOU)                            | No verificado en esos módulos        |
| DB-013                          | Dos asignaciones de modelo vigentes por carrera                                                                                        | P3      | **Potencial**                                     | No verificado                        |
| DB-008                          | Pool agotable por conexión anidada dentro de transacción tenant                                                                        | P3      | **Potencial**                                     | No verificado                        |
| BL-003 / DV-005                 | Cuenta del estudiante activa tras estado final; plan de condonación sin atar al estado del beneficiario ni al periodo                  | P3      | **Confirmado** (BL-003)                           | **Confirmado** (DV-005)              |
| BL-004 / DV-003 / ID-003        | Cambio de correo por el operador y toma de cuenta                                                                                      | P3 / P2 | **Confirmado** (lógica) / Potencial (explotación) | **Confirmado**                       |
| BL-006 / DV-002                 | Decisión terminal por un solo operador                                                                                                 | P3 / P2 | **Potencial**                                     | **Confirmado** (regla por confirmar) |
| BL-007                          | Estado de la IES no se aplica                                                                                                          | P3      | **Confirmado**                                    | No verificado                        |
| BL-009                          | Cambios de programa sin efecto sobre beneficiarios vigentes                                                                            | P4      | **Confirmado**                                    | No verificado                        |
| BL-010                          | Importación de hasta 1000 filas y correos sin cuota                                                                                    | P3      | **Confirmado**                                    | Parcial (`Idempotency-Key` opcional) |
| BL-011                          | Segregación de funciones solo prevista, no exigida en BD                                                                               | P3      | **Potencial**                                     | No verificado                        |
| BL-012 / BL-013                 | Edición de periodo OPEN con carrera; documento sin forma canónica                                                                      | P4      | **Potencial**                                     | No verificado                        |
| BL-014                          | Módulos solo en BD (sin API)                                                                                                           | P4      | **Confirmado** (limitación)                       | Reemplazado por DV-*                 |
| DV-001                          | Horas de condonación autoreportadas, sin validar fecha, tope ni verificación, sin anulación; la evidencia no se liga a ejecuciones     | P2      | No aplicable                                      | **Confirmado**                       |
| DV-004                          | TOCTOU en edición de plan y registro de ejecuciones (el snapshot de `plan_versions` puede diferir del plan aprobado)                   | P3      | No aplicable                                      | **Potencial**                        |
| DV-006                          | Promociones: el operador evalúa, ajusta y ejecuta sin segunda firma (excepción NOT_ELIGIBLE sí exige ADMIN)                            | P3      | No aplicable                                      | **Confirmado** (regla por confirmar) |
| DV-007                          | Promoción ejecuta sobre evaluación guardada; la reapertura o devolución posterior no la invalida                                       | P3      | No aplicable                                      | **Potencial**                        |
| DV-011                          | Bienestar: correcciones sin motivo obligatorio y sin historial de notas                                                                | P3      | No aplicable                                      | **Confirmado**                       |
| DV-013                          | Operador cierra alertas de riesgo ALTO; motivos de sistema suplantables                                                                | P3      | No aplicable                                      | **Confirmado**                       |
| DV-014                          | Aviso de alertas marcado antes de enviar, sin reintento; barridos en cada réplica                                                      | P3      | No aplicable                                      | **Confirmado**                       |
| DV-016                          | Concentración de funciones en ADMIN (sube, acepta, aprueba, evalúa, cierra)                                                            | P3      | No aplicable                                      | **Confirmado**                       |
| DV-017 a DV-019, DV-022, DV-023 | Acciones de alerta sin bloqueo, evidencia sobre periodo cerrado, almacenamiento, política de riesgo sin versión, borradores ilimitados | P4      | No aplicable                                      | **Confirmado**                       |

## 3. TOCTOU: escenarios y remedio

| Escenario                                  | Dónde                           | Efecto                                              | Remedio                                                                        |
| ------------------------------------------ | ------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------ |
| Doble `POST /academic-periods/:id/open`    | `period-lifecycle.service`      | Evento y correos de plazos duplicados               | `UPDATE ... WHERE status=$from` y comprobar `count`; o `SELECT ... FOR UPDATE` |
| `approve` y `reject` de cierre simultáneos | `period-ies.service`            | IES `closed=true` con solicitud en NULL             | Igual                                                                          |
| Dos asignaciones con periodos distintos    | `grading-model-assignments`     | Dos versiones vigentes                              | Índice único parcial `WHERE to_period_id IS NULL` + bloqueo de filas           |
| PATCH de plan frente a `submit`            | `condonation-plans` (develop)   | Plan IN_REVIEW con contenido distinto de su versión | `FOR UPDATE` en `withPlan` o `updateMany WHERE status IN (...)`                |
| Ejecución registrada tras `submit-report`  | `plan-executions` (develop)     | Horas fuera de la congelación del informe           | `FOR SHARE` del plan y revalidación                                            |
| `reopen` tras ejecutar promociones         | `promotion-execution` (develop) | Promociones inconsistentes con notas corregidas     | Bloquear `reopen` o exigir reversión explícita                                 |

Bien resuelto (**Mitigado**): estado del beneficiario (CAS + 409), unicidad de documento y correo (índices únicos convertidos a 409), advisory locks por beneficiario, un export activo por usuario.

## 4. Recomendaciones prioritarias

1. Reapertura por IES con motivo y auditoría (BL-001) y bloqueos/CAS en las transiciones de periodo (BL-002).
2. Política de cuenta del estudiante en estados terminales y verificación del correo nuevo (BL-003, BL-004).
3. Exigir ADMIN o doble aprobación para BENEFIT_LOST y GRADUATED manual (BL-006, DV-002).
4. Estado de verificación por ejecución y tope por actividad en condonación (DV-001).
5. Triggers de transición y solo-inserción para historiales (DB-011).

## 5. No verificado

Reglas funcionales sin frontend ni documento de producto confirmado (secciones 5.1, 11, F6, F9 del diseño funcional); comportamiento bajo carga real; si develop corrigió BL-001, BL-002, BL-007 o DB-012/013 (no se reportó).
