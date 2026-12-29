# Matriz de acceso por endpoint

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

132 operaciones, las mismas que [openapi.json](../api/openapi.json) (contrastadas por script: ninguna falta ni sobra, y las 6 públicas coinciden con las operaciones sin `security`). La tabla se genera leyendo los decoradores de los controladores y la [matriz de permisos](roles-permissions.md); el alcance y las notas se revisaron en los servicios.

Claves: **A** ADMIN · **S** SUPERVISOR · **O** IES_OPERATOR · **E** STUDENT. «Roles efectivos» combina el permiso de la ruta con las restricciones por rol del servicio que cierran toda la operación; las parciales van en «Notas».

Aplica a toda ruta salvo las públicas: JWT `Authorization: Bearer` y sesión viva en base de datos (401), permiso (403) y alcance (404). Sin decorador, la ruta queda denegada.

- **CSRF:** exigido (`X-CSRF-Token`) en todo método que no sea GET, HEAD u OPTIONS, incluso con Bearer. Exentas: las cinco rutas `POST /api/v1/auth/*` y `/api/auth/*` ([`app.setup.ts`](../../app/src/app.setup.ts#L22)).
- **Límite:** contado en memoria por instancia. Las peticiones rechazadas con 401 o 403 no consumen cuota (F-SEC-02). Los `100/s` son [el global](../../app/src/config/throttle.ts).
- `GET /api/v1/csrf-token` no es una operación de controlador ni está en openapi.json: la sirve el [middleware CSRF](../../app/src/config/csrf.ts#L83), sin autenticación y antes del throttler (sin límite).

### academic-periods

| #   | Método | Ruta                                                              | Permiso                  | Roles efectivos | Alcance                         | CSRF      | Límite           | Notas          |
| --- | ------ | ----------------------------------------------------------------- | ------------------------ | --------------- | ------------------------------- | --------- | ---------------- | -------------- |
| 1   | GET    | `/api/v1/academic-periods`                                        | cualquier autenticado    | A S O E         | Calendarios recortados a su IES | No aplica | 100/s por cuenta |                |
| 2   | POST   | `/api/v1/academic-periods`                                        | `ies:configure`          | A               | Global                          | Sí        | 100/s por cuenta |                |
| 3   | GET    | `/api/v1/academic-periods/{id}`                                   | cualquier autenticado    | A S O E         | Calendarios recortados a su IES | No aplica | 100/s por cuenta |                |
| 4   | PATCH  | `/api/v1/academic-periods/{id}`                                   | `ies:configure`          | A               | Global                          | Sí        | 100/s por cuenta |                |
| 5   | POST   | `/api/v1/academic-periods/{id}/close`                             | `period-closure:approve` | A               | Global                          | Sí        | 100/s por cuenta |                |
| 6   | POST   | `/api/v1/academic-periods/{id}/open`                              | `ies:configure`          | A               | Global                          | Sí        | 100/s por cuenta |                |
| 7   | POST   | `/api/v1/academic-periods/{id}/reopen`                            | `period:reopen`          | A               | Global                          | Sí        | 100/s por cuenta |                |
| 8   | GET    | `/api/v1/academic-periods/{periodId}/ies`                         | cualquier autenticado    | A S O E         | Filtro por IES                  | No aplica | 100/s por cuenta | E recibe vacío |
| 9   | GET    | `/api/v1/academic-periods/{periodId}/ies/{iesId}`                 | cualquier autenticado    | A S O E         | IES (404)                       | No aplica | 100/s por cuenta |                |
| 10  | POST   | `/api/v1/academic-periods/{periodId}/ies/{iesId}/close`           | `period-closure:approve` | A               | Global                          | Sí        | 100/s por cuenta |                |
| 11  | POST   | `/api/v1/academic-periods/{periodId}/ies/{iesId}/extend-deadline` | `ies:configure`          | A               | Global                          | Sí        | 100/s por cuenta |                |
| 12  | POST   | `/api/v1/academic-periods/{periodId}/ies/{iesId}/reject-closure`  | `period-closure:approve` | A               | Global                          | Sí        | 100/s por cuenta |                |
| 13  | POST   | `/api/v1/academic-periods/{periodId}/ies/{iesId}/request-closure` | `period-closure:request` | O               | IES propia (404)                | Sí        | 100/s por cuenta |                |

### academic-tracking

| #   | Método | Ruta                                                                | Permiso                                                              | Roles efectivos | Alcance                       | CSRF      | Límite           | Notas |
| --- | ------ | ------------------------------------------------------------------- | -------------------------------------------------------------------- | --------------- | ----------------------------- | --------- | ---------------- | ----- |
| 14  | GET    | `/api/v1/beneficiaries/{beneficiaryId}/tracking-records/{periodId}` | `tracking-record:create` o `tracking-record:review` o `reports:view` | A S O E         | Beneficiario en alcance (404) | No aplica | 100/s por cuenta |       |
| 15  | GET    | `/api/v1/tracking-records`                                          | `tracking-record:create` o `tracking-record:review` o `reports:view` | A S O E         | Filtro por alcance            | No aplica | 100/s por cuenta |       |
| 16  | POST   | `/api/v1/tracking-records`                                          | `tracking-record:create`                                             | O               | Beneficiario en alcance (404) | Sí        | 100/s por cuenta |       |
| 17  | GET    | `/api/v1/tracking-records/{id}`                                     | `tracking-record:create` o `tracking-record:review` o `reports:view` | A S O E         | Ficha en alcance (404)        | No aplica | 100/s por cuenta |       |
| 18  | POST   | `/api/v1/tracking-records/{id}/close`                               | `tracking-record:review`                                             | A               | Ficha en alcance (404)        | Sí        | 100/s por cuenta |       |
| 19  | POST   | `/api/v1/tracking-records/{id}/cutoff-grades`                       | `tracking-record:create`                                             | O               | Ficha en alcance (404)        | Sí        | 100/s por cuenta |       |
| 20  | PATCH  | `/api/v1/tracking-records/{id}/cutoff-grades/{cutoffId}`            | `tracking-record:create`                                             | O               | Ficha en alcance (404)        | Sí        | 100/s por cuenta |       |
| 21  | GET    | `/api/v1/tracking-records/{id}/cutoff-grades/{cutoffId}/history`    | `tracking-record:create` o `tracking-record:review` o `reports:view` | A S O E         | Ficha en alcance (404)        | No aplica | 100/s por cuenta |       |
| 22  | PATCH  | `/api/v1/tracking-records/{id}/metrics`                             | `tracking-record:create`                                             | O               | Ficha en alcance (404)        | Sí        | 100/s por cuenta |       |
| 23  | POST   | `/api/v1/tracking-records/{id}/request-closure`                     | `tracking-record:create`                                             | O               | Ficha en alcance (404)        | Sí        | 100/s por cuenta |       |
| 24  | POST   | `/api/v1/tracking-records/{id}/return-for-correction`               | `tracking-record:review`                                             | A               | Ficha en alcance (404)        | Sí        | 100/s por cuenta |       |

### alert-actions

| #   | Método | Ruta                                     | Permiso           | Roles efectivos | Alcance                | CSRF      | Límite           | Notas |
| --- | ------ | ---------------------------------------- | ----------------- | --------------- | ---------------------- | --------- | ---------------- | ----- |
| 25  | GET    | `/api/v1/alert-actions`                  | `students:view`   | A S O           | Filtro por IES         | No aplica | 100/s por cuenta |       |
| 26  | GET    | `/api/v1/alerts/{id}/actions`            | `students:view`   | A S O           | IES de la alerta (404) | No aplica | 100/s por cuenta |       |
| 27  | POST   | `/api/v1/alerts/{id}/actions`            | `students:manage` | A O             | IES de la alerta (404) | Sí        | 100/s por cuenta |       |
| 28  | PATCH  | `/api/v1/alerts/{id}/actions/{actionId}` | `students:manage` | A O             | IES de la alerta (404) | Sí        | 100/s por cuenta |       |

### audit

| #   | Método | Ruta                    | Permiso          | Roles efectivos | Alcance             | CSRF      | Límite           | Notas |
| --- | ------ | ----------------------- | ---------------- | --------------- | ------------------- | --------- | ---------------- | ----- |
| 29  | GET    | `/api/v1/audit-entries` | `audit-log:view` | A               | Global (solo ADMIN) | No aplica | 100/s por cuenta |       |

### auth

| #   | Método | Ruta                                | Permiso               | Roles efectivos | Alcance       | CSRF       | Límite           | Notas                    |
| --- | ------ | ----------------------------------- | --------------------- | --------------- | ------------- | ---------- | ---------------- | ------------------------ |
| 30  | POST   | `/api/v1/auth/login`                | público               | público         | Sin identidad | **Exenta** | 100/s por IP     |                          |
| 31  | POST   | `/api/v1/auth/logout`               | público               | público         | Sin identidad | **Exenta** | 100/s por IP     |                          |
| 32  | GET    | `/api/v1/auth/me`                   | cualquier autenticado | A S O E         | Propia cuenta | No aplica  | 100/s por cuenta |                          |
| 33  | POST   | `/api/v1/auth/refresh`              | público               | público         | Sin identidad | **Exenta** | 100/s por IP     |                          |
| —   | GET    | `/api/v1/auth/sessions`             | cualquier autenticado | A S O E         | Propia cuenta | No aplica  | 100/s por cuenta |                          |
| —   | POST   | `/api/v1/auth/sessions/{id}/revoke` | cualquier autenticado | A S O E         | Propia cuenta | Exigido    | 100/s por cuenta | Ajena o inexistente: 404 |
| —   | POST   | `/api/v1/auth/logout-others`        | cualquier autenticado | A S O E         | Propia cuenta | Exigido    | 100/s por cuenta |                          |

### beneficiaries

| #   | Método | Ruta                                    | Permiso                               | Roles efectivos | Alcance                           | CSRF      | Límite                                        | Notas                                                                                 |
| --- | ------ | --------------------------------------- | ------------------------------------- | --------------- | --------------------------------- | --------- | --------------------------------------------- | ------------------------------------------------------------------------------------- |
| 34  | GET    | `/api/v1/beneficiaries`                 | `students:view`                       | A S O           | Filtro por alcance                | No aplica | 100/s por cuenta                              |                                                                                       |
| 35  | POST   | `/api/v1/beneficiaries`                 | `students:manage`                     | A O             | Beneficiario/IES en alcance (404) | Sí        | 100/s por cuenta                              |                                                                                       |
| 36  | GET    | `/api/v1/beneficiaries/{id}`            | `students:view`                       | A S O           | Beneficiario/IES en alcance (404) | No aplica | 100/s por cuenta                              |                                                                                       |
| 37  | PATCH  | `/api/v1/beneficiaries/{id}`            | `students:manage`                     | A O             | Beneficiario/IES en alcance (404) | Sí        | 100/s por cuenta                              | programa/semestre solo ADMIN                                                          |
| 38  | PATCH  | `/api/v1/beneficiaries/{id}/status`     | `students:manage` o `benefit:reverse` | A S O           | Beneficiario/IES en alcance (404) | Sí        | 100/s por cuenta                              | S solo reversa WITHDRAWN(BENEFIT_LOSS)→SUSPENDED; O no fija BENEFIT_LOSS ni GRADUATED |
| 39  | POST   | `/api/v1/beneficiaries/import`          | `students:manage`                     | A O             | IES por fila (`assertIesAccess`)  | Sí        | 100/s por cuenta; 2 simultáneas por instancia |                                                                                       |
| 40  | POST   | `/api/v1/beneficiaries/import/validate` | `students:manage`                     | A O             | IES por fila (`assertIesAccess`)  | Sí        | 100/s por cuenta; 2 simultáneas por instancia |                                                                                       |

### condonation-plans

| #   | Método | Ruta                                               | Permiso                                                 | Roles efectivos | Alcance                       | CSRF      | Límite           | Notas                                         |
| --- | ------ | -------------------------------------------------- | ------------------------------------------------------- | --------------- | ----------------------------- | --------- | ---------------- | --------------------------------------------- |
| 41  | GET    | `/api/v1/condonation-plans`                        | `plan:edit` o `plan:approve` o `plan:activities:record` | A S O E         | Filtro por alcance            | No aplica | 100/s por cuenta |                                               |
| 42  | POST   | `/api/v1/condonation-plans`                        | `plan:edit`                                             | O               | Beneficiario en alcance (404) | Sí        | 100/s por cuenta |                                               |
| 43  | GET    | `/api/v1/condonation-plans/{id}`                   | `plan:edit` o `plan:approve` o `plan:activities:record` | A S O E         | Plan en alcance (404)         | No aplica | 100/s por cuenta |                                               |
| 44  | PATCH  | `/api/v1/condonation-plans/{id}`                   | `plan:edit`                                             | O               | Plan en alcance (404)         | Sí        | 100/s por cuenta |                                               |
| 45  | POST   | `/api/v1/condonation-plans/{id}/activities`        | `plan:activities:record`                                | O E             | Plan en alcance (404)         | Sí        | 100/s por cuenta |                                               |
| 46  | POST   | `/api/v1/condonation-plans/{id}/close`             | `plan:approve`                                          | A               | Plan en alcance (404)         | Sí        | 100/s por cuenta | el servicio exige ADMIN (403): S recibe 403   |
| 47  | GET    | `/api/v1/condonation-plans/{id}/closure`           | `reports:view`                                          | A S O E         | Plan en alcance (404)         | No aplica | 100/s por cuenta |                                               |
| 48  | POST   | `/api/v1/condonation-plans/{id}/evaluate`          | `plan:approve`                                          | A S             | Plan en alcance (404)         | Sí        | 100/s por cuenta |                                               |
| 49  | POST   | `/api/v1/condonation-plans/{id}/review`            | `plan:approve`                                          | A S             | Plan en alcance (404)         | Sí        | 100/s por cuenta |                                               |
| —   | POST   | `/api/v1/condonation-plans/{id}/return`            | `plan:edit`                                             | O               | Plan en alcance (404)         | Sí        | 100/s por cuenta |                                               |
| —   | POST   | `/api/v1/condonation-plans/{id}/submit-correction` | `plan:activities:record`                                | E               | Plan en alcance (404)         | Sí        | 100/s por cuenta | el servicio exige STUDENT (403): O recibe 403 |
| 50  | POST   | `/api/v1/condonation-plans/{id}/submit`            | `plan:edit`                                             | O               | Plan en alcance (404)         | Sí        | 100/s por cuenta |                                               |
| 51  | POST   | `/api/v1/condonation-plans/{id}/submit-report`     | `plan:edit`                                             | O               | Plan en alcance (404)         | Sí        | 100/s por cuenta |                                               |
| 52  | GET    | `/api/v1/condonation-plans/{id}/versions`          | `plan:edit` o `plan:approve`                            | A S O           | Plan en alcance (404)         | No aplica | 100/s por cuenta |                                               |
| 53  | GET    | `/api/v1/condonation-plans/activity-catalog`       | `plan:edit` o `plan:approve` o `plan:activities:record` | A S O E         | Catálogo global               | No aplica | 100/s por cuenta |                                               |

### dashboard

| #   | Método | Ruta                          | Permiso               | Roles efectivos | Alcance                               | CSRF      | Límite           | Notas |
| --- | ------ | ----------------------------- | --------------------- | --------------- | ------------------------------------- | --------- | ---------------- | ----- |
| 54  | GET    | `/api/v1/dashboard/analytics` | cualquier autenticado | A S O E         | Filtro por alcance (E: solo sí mismo) | No aplica | 100/s por cuenta |       |

### evidences

| #   | Método | Ruta                                                                  | Permiso                            | Roles efectivos | Alcance                       | CSRF      | Límite                                                 | Notas |
| --- | ------ | --------------------------------------------------------------------- | ---------------------------------- | --------------- | ----------------------------- | --------- | ------------------------------------------------------ | ----- |
| 55  | GET    | `/api/v1/beneficiaries/{beneficiaryId}/evidences`                     | `evidence:upload` o `plan:approve` | A S O E         | Beneficiario en alcance (404) | No aplica | 60/min por cuenta                                      |       |
| 56  | POST   | `/api/v1/beneficiaries/{beneficiaryId}/evidences`                     | `evidence:upload`                  | A O E           | Beneficiario en alcance (404) | Sí        | 60/min por cuenta; 8 subidas simultáneas por instancia |       |
| 57  | GET    | `/api/v1/beneficiaries/{beneficiaryId}/evidences/{evidenceId}`        | `evidence:upload` o `plan:approve` | A S O E         | Beneficiario en alcance (404) | No aplica | 60/min por cuenta                                      |       |
| 58  | GET    | `/api/v1/beneficiaries/{beneficiaryId}/evidences/{evidenceId}/file`   | `evidence:upload` o `plan:approve` | A S O E         | Beneficiario en alcance (404) | No aplica | 60/min por cuenta                                      |       |
| 59  | PATCH  | `/api/v1/beneficiaries/{beneficiaryId}/evidences/{evidenceId}/review` | `plan:approve`                     | A S             | Beneficiario en alcance (404) | Sí        | 60/min por cuenta                                      |       |

### grading-models

| #   | Método | Ruta                                                 | Permiso                   | Roles efectivos | Alcance                                                         | CSRF      | Límite           | Notas                        |
| --- | ------ | ---------------------------------------------------- | ------------------------- | --------------- | --------------------------------------------------------------- | --------- | ---------------- | ---------------------------- |
| 60  | GET    | `/api/v1/grading-model-templates`                    | `grading-model:configure` | A O             | Catálogo global, sin alcance                                    | No aplica | 100/s por cuenta |                              |
| 61  | POST   | `/api/v1/grading-model-versions`                     | `grading-model:configure` | A               | Catálogo global: el servicio exige rol ADMIN (403)              | Sí        | 100/s por cuenta | O pasa el guard y recibe 403 |
| 62  | GET    | `/api/v1/grading-model-versions/{id}`                | cualquier autenticado     | A S O E         | Catálogo global, sin alcance                                    | No aplica | 100/s por cuenta | incluye borradores           |
| 63  | PATCH  | `/api/v1/grading-model-versions/{id}`                | `grading-model:configure` | A               | Catálogo global: el servicio exige rol ADMIN (403)              | Sí        | 100/s por cuenta | O pasa el guard y recibe 403 |
| 64  | POST   | `/api/v1/grading-model-versions/{id}/publish`        | `grading-model:configure` | A               | Catálogo global: el servicio exige rol ADMIN (403)              | Sí        | 100/s por cuenta | O pasa el guard y recibe 403 |
| 65  | GET    | `/api/v1/grading-models`                             | cualquier autenticado     | A S O E         | Catálogo global, sin alcance                                    | No aplica | 100/s por cuenta | incluye borradores           |
| 66  | POST   | `/api/v1/grading-models`                             | `grading-model:configure` | A               | Catálogo global: el servicio exige rol ADMIN (403)              | Sí        | 100/s por cuenta | O pasa el guard y recibe 403 |
| 67  | GET    | `/api/v1/grading-models/{id}`                        | cualquier autenticado     | A S O E         | Catálogo global, sin alcance                                    | No aplica | 100/s por cuenta | incluye borradores           |
| 68  | GET    | `/api/v1/ies/{iesId}/grading-model-assignments`      | cualquier autenticado     | A S O E         | IES (404 fuera de alcance)                                      | No aplica | 100/s por cuenta | E recibe 404                 |
| 69  | POST   | `/api/v1/ies/{iesId}/grading-model-assignments`      | `grading-model:configure` | A O             | IES vía `IesService.findOne` + `canConfigureGradingModel` (403) | Sí        | 100/s por cuenta | O solo si su IES delega      |
| 70  | GET    | `/api/v1/ies/{iesId}/grading-model-assignments/{id}` | cualquier autenticado     | A S O E         | IES (404 fuera de alcance)                                      | No aplica | 100/s por cuenta | E recibe 404                 |

### health

| #   | Método | Ruta      | Permiso | Roles efectivos | Alcance       | CSRF      | Límite       | Notas |
| --- | ------ | --------- | ------- | --------------- | ------------- | --------- | ------------ | ----- |
| 71  | GET    | `/health` | público | público         | Sin identidad | No aplica | 100/s por IP |       |

### ies

| #   | Método | Ruta               | Permiso               | Roles efectivos | Alcance        | CSRF      | Límite           | Notas                |
| --- | ------ | ------------------ | --------------------- | --------------- | -------------- | --------- | ---------------- | -------------------- |
| 72  | GET    | `/api/v1/ies`      | cualquier autenticado | A S O E         | Filtro por IES | No aplica | 100/s por cuenta | E recibe lista vacía |
| 73  | POST   | `/api/v1/ies`      | `ies:configure`       | A               | Global         | Sí        | 100/s por cuenta |                      |
| 74  | GET    | `/api/v1/ies/{id}` | cualquier autenticado | A S O E         | IES (404)      | No aplica | 100/s por cuenta | E recibe 404         |
| 75  | PATCH  | `/api/v1/ies/{id}` | `ies:configure`       | A               | Global         | Sí        | 100/s por cuenta |                      |

### password-recovery

| #   | Método | Ruta                           | Permiso | Roles efectivos | Alcance       | CSRF       | Límite       | Notas |
| --- | ------ | ------------------------------ | ------- | --------------- | ------------- | ---------- | ------------ | ----- |
| 76  | POST   | `/api/v1/auth/forgot-password` | público | público         | Sin identidad | **Exenta** | 3/min por IP |       |
| 77  | POST   | `/api/v1/auth/reset-password`  | público | público         | Sin identidad | **Exenta** | 5/min por IP |       |

### programs

| #   | Método | Ruta                           | Permiso               | Roles efectivos | Alcance        | CSRF      | Límite           | Notas          |
| --- | ------ | ------------------------------ | --------------------- | --------------- | -------------- | --------- | ---------------- | -------------- |
| 78  | GET    | `/api/v1/program-stats`        | cualquier autenticado | A S O E         | Filtro por IES | No aplica | 100/s por cuenta | E recibe vacío |
| 79  | GET    | `/api/v1/programs`             | cualquier autenticado | A S O E         | Filtro por IES | No aplica | 100/s por cuenta | E recibe vacío |
| 80  | POST   | `/api/v1/programs`             | `ies:configure`       | A               | Global         | Sí        | 100/s por cuenta |                |
| 81  | GET    | `/api/v1/programs/{id}`        | cualquier autenticado | A S O E         | IES (404)      | No aplica | 100/s por cuenta |                |
| 82  | PATCH  | `/api/v1/programs/{id}`        | `ies:configure`       | A               | Global         | Sí        | 100/s por cuenta |                |
| 83  | PATCH  | `/api/v1/programs/{id}/status` | `ies:configure`       | A               | Global         | Sí        | 100/s por cuenta |                |

### promotions

| #   | Método | Ruta                                            | Permiso                                                          | Roles efectivos | Alcance                         | CSRF      | Límite           | Notas |
| --- | ------ | ----------------------------------------------- | ---------------------------------------------------------------- | --------------- | ------------------------------- | --------- | ---------------- | ----- |
| 84  | GET    | `/api/v1/promotion-evaluations`                 | `promotion:run` o `promotion:approve-exception` o `reports:view` | A S O E         | Filtro por IES; E vacío         | No aplica | 100/s por cuenta |       |
| 85  | POST   | `/api/v1/promotion-evaluations`                 | `promotion:run`                                                  | A O             | IES resueltas por alcance (404) | Sí        | 100/s por cuenta |       |
| 86  | GET    | `/api/v1/promotion-evaluations/{id}`            | `promotion:run` o `promotion:approve-exception` o `reports:view` | A S O E         | IES (404); E siempre 404        | No aplica | 100/s por cuenta |       |
| 87  | PATCH  | `/api/v1/promotion-evaluations/{id}/adjustment` | `promotion:run`                                                  | A O             | IES (404); E siempre 404        | Sí        | 100/s por cuenta |       |
| 88  | GET    | `/api/v1/promotion-exceptions`                  | `promotion:run` o `promotion:approve-exception` o `reports:view` | A S O E         | Filtro por IES; E vacío         | No aplica | 100/s por cuenta |       |
| 89  | POST   | `/api/v1/promotion-exceptions`                  | `promotion:run`                                                  | A O             | IES de la evaluación (404)      | Sí        | 100/s por cuenta |       |
| 90  | GET    | `/api/v1/promotion-exceptions/{id}`             | `promotion:run` o `promotion:approve-exception` o `reports:view` | A S O E         | IES (404); E siempre 404        | No aplica | 100/s por cuenta |       |
| 91  | POST   | `/api/v1/promotion-exceptions/{id}/approve`     | `promotion:approve-exception`                                    | A               | IES (404); E siempre 404        | Sí        | 100/s por cuenta |       |
| 92  | POST   | `/api/v1/promotion-exceptions/{id}/reject`      | `promotion:approve-exception`                                    | A               | IES (404); E siempre 404        | Sí        | 100/s por cuenta |       |
| 93  | GET    | `/api/v1/promotions`                            | `promotion:run` o `promotion:approve-exception` o `reports:view` | A S O E         | Filtro por alcance              | No aplica | 100/s por cuenta |       |
| 94  | GET    | `/api/v1/promotions/{id}`                       | `promotion:run` o `promotion:approve-exception` o `reports:view` | A S O E         | Estudiante/IES (404)            | No aplica | 100/s por cuenta |       |
| 95  | GET    | `/api/v1/promotions/{id}/improvement-plan`      | `reports:view`                                                   | A S O E         | Estudiante/IES (404)            | No aplica | 100/s por cuenta |       |
| 96  | POST   | `/api/v1/promotions/execute`                    | `promotion:run`                                                  | A O             | IES resueltas por alcance (404) | Sí        | 100/s por cuenta |       |

### reports

| #   | Método | Ruta                               | Permiso  | Roles efectivos | Alcance                               | CSRF      | Límite           | Notas              |
| --- | ------ | ---------------------------------- | -------- | --------------- | ------------------------------------- | --------- | ---------------- | ------------------ |
| 97  | GET    | `/api/v1/report-exports`           | `export` | A S O           | Solo el solicitante (mismo rol e IES) | No aplica | 100/s por cuenta |                    |
| 98  | POST   | `/api/v1/report-exports`           | `export` | A S O           | Solo el solicitante (mismo rol e IES) | Sí        | 100/s por cuenta | IES forzada para O |
| 99  | GET    | `/api/v1/report-exports/{id}`      | `export` | A S O           | Solo el solicitante (mismo rol e IES) | No aplica | 100/s por cuenta |                    |
| 100 | GET    | `/api/v1/report-exports/{id}/file` | `export` | A S O           | Solo el solicitante (mismo rol e IES) | No aplica | 100/s por cuenta |                    |

### risk

| #   | Método | Ruta                                                                            | Permiso           | Roles efectivos | Alcance                       | CSRF      | Límite           | Notas                                          |
| --- | ------ | ------------------------------------------------------------------------------- | ----------------- | --------------- | ----------------------------- | --------- | ---------------- | ---------------------------------------------- |
| 101 | GET    | `/api/v1/alerts`                                                                | `students:view`   | A S O           | Filtro por IES                | No aplica | 100/s por cuenta |                                                |
| 102 | POST   | `/api/v1/alerts/{id}/close`                                                     | `students:manage` | A O             | IES de la alerta (404)        | Sí        | 100/s por cuenta |                                                |
| 103 | GET    | `/api/v1/alerts/{id}/history`                                                   | `students:view`   | A S O           | IES de la alerta (404)        | No aplica | 100/s por cuenta |                                                |
| 104 | GET    | `/api/v1/beneficiaries/{beneficiaryId}/risk-assessments`                        | `reports:view`    | A S O E         | Beneficiario en alcance (404) | No aplica | 100/s por cuenta | `appliedRules` solo ADMIN; E no ve CONDONATION |
| 105 | GET    | `/api/v1/beneficiaries/{beneficiaryId}/risk-assessments/{periodId}`             | `reports:view`    | A S O E         | Beneficiario en alcance (404) | No aplica | 100/s por cuenta | `appliedRules` solo ADMIN; E no ve CONDONATION |
| 106 | POST   | `/api/v1/beneficiaries/{beneficiaryId}/risk-assessments/{periodId}/recalculate` | `students:manage` | A O             | Beneficiario en alcance (404) | Sí        | 100/s por cuenta |                                                |
| 107 | GET    | `/api/v1/beneficiaries/{beneficiaryId}/risk-explanations`                       | `students:view`   | A S O           | Beneficiario en alcance (404) | No aplica | 100/s por cuenta |                                                |
| 108 | GET    | `/api/v1/dashboard/students`                                                    | `students:view`   | A S O           | Filtro por IES                | No aplica | 100/s por cuenta |                                                |
| 109 | GET    | `/api/v1/risk-policies/{scope}`                                                 | `ies:configure`   | A               | Global                        | No aplica | 100/s por cuenta |                                                |
| 110 | PATCH  | `/api/v1/risk-policies/{scope}`                                                 | `ies:configure`   | A               | Global                        | Sí        | 100/s por cuenta |                                                |

### self-reports

| #   | Método | Ruta                                 | Permiso                 | Roles efectivos | Alcance              | CSRF      | Límite           | Notas                               |
| --- | ------ | ------------------------------------ | ----------------------- | --------------- | -------------------- | --------- | ---------------- | ----------------------------------- |
| 111 | GET    | `/api/v1/self-report-availability`   | `self-report:fill`      | E               | Propio estudiante    | No aplica | 100/s por cuenta |                                     |
| 112 | GET    | `/api/v1/self-report-exports`        | `export`                | A S O           | Filtro por IES       | No aplica | 100/s por cuenta | respuestas detalladas solo ADMIN    |
| 113 | GET    | `/api/v1/self-report-forms`          | `self-report:configure` | A               | Global               | No aplica | 100/s por cuenta |                                     |
| 114 | POST   | `/api/v1/self-report-forms`          | `self-report:configure` | A               | Global               | Sí        | 100/s por cuenta |                                     |
| 115 | GET    | `/api/v1/self-report-forms/{id}`     | `self-report:configure` | A               | Global               | No aplica | 100/s por cuenta |                                     |
| 116 | GET    | `/api/v1/self-report-questions`      | `self-report:configure` | A               | Global               | No aplica | 100/s por cuenta |                                     |
| 117 | GET    | `/api/v1/self-report-questions/{id}` | `self-report:configure` | A               | Global               | No aplica | 100/s por cuenta |                                     |
| 118 | GET    | `/api/v1/self-reports`               | `reports:view`          | A S O E         | Filtro por alcance   | No aplica | 100/s por cuenta | respuestas solo ADMIN y el propio E |
| 119 | POST   | `/api/v1/self-reports`               | `self-report:fill`      | E               | Propio estudiante    | Sí        | 100/s por cuenta |                                     |
| 120 | GET    | `/api/v1/self-reports/{id}`          | `reports:view`          | A S O E         | Estudiante/IES (404) | No aplica | 100/s por cuenta | respuestas solo ADMIN y el propio E |

### users

| #   | Método | Ruta                        | Permiso        | Roles efectivos | Alcance             | CSRF      | Límite           | Notas |
| --- | ------ | --------------------------- | -------------- | --------------- | ------------------- | --------- | ---------------- | ----- |
| 121 | GET    | `/api/v1/users`             | `users:manage` | A               | Global (solo ADMIN) | No aplica | 100/s por cuenta |       |
| 122 | POST   | `/api/v1/users`             | `users:manage` | A               | Global (solo ADMIN) | Sí        | 100/s por cuenta |       |
| 123 | GET    | `/api/v1/users/{id}`        | `users:manage` | A               | Global (solo ADMIN) | No aplica | 100/s por cuenta |       |
| 124 | PATCH  | `/api/v1/users/{id}`        | `users:manage` | A               | Global (solo ADMIN) | Sí        | 100/s por cuenta |       |
| 125 | PATCH  | `/api/v1/users/{id}/status` | `users:manage` | A               | Global (solo ADMIN) | Sí        | 100/s por cuenta |       |

### wellbeing

| #   | Método | Ruta                                                                             | Permiso            | Roles efectivos | Alcance                       | CSRF      | Límite           | Notas |
| --- | ------ | -------------------------------------------------------------------------------- | ------------------ | --------------- | ----------------------------- | --------- | ---------------- | ----- |
| 126 | GET    | `/api/v1/beneficiaries/{beneficiaryId}/wellbeing-indicators`                     | `wellbeing:view`   | A O             | Beneficiario en alcance (404) | No aplica | 100/s por cuenta |       |
| 127 | GET    | `/api/v1/tracking-records/{trackingRecordId}/wellbeing-frequency`                | `wellbeing:view`   | A O             | Ficha en alcance (404)        | No aplica | 100/s por cuenta |       |
| 128 | PATCH  | `/api/v1/tracking-records/{trackingRecordId}/wellbeing-frequency`                | `ies:configure`    | A               | Ficha en alcance (404)        | Sí        | 100/s por cuenta |       |
| 129 | GET    | `/api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators`               | `wellbeing:view`   | A O             | Ficha en alcance (404)        | No aplica | 100/s por cuenta |       |
| 130 | POST   | `/api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators`               | `wellbeing:record` | O               | Ficha en alcance (404)        | Sí        | 100/s por cuenta |       |
| 131 | GET    | `/api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators/{indicatorId}` | `wellbeing:view`   | A O             | Ficha en alcance (404)        | No aplica | 100/s por cuenta |       |
| 132 | PATCH  | `/api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators/{indicatorId}` | `wellbeing:record` | O               | Ficha en alcance (404)        | Sí        | 100/s por cuenta |       |

## Rutas nativas de better-auth (`/api/auth/*`)

Montadas con `server.all` en Express ([`mount-better-auth.ts`](../../app/src/modules/auth/setup/mount-better-auth.ts#L29)): **no** pasan por guards, permisos, Zod, throttler, CSRF ni interceptores de Nest. No figuran en openapi.json. Lista obtenida de la instancia de better-auth 1.7.30 con la misma clase de configuración (correo y contraseña, `jwt`, `openAPI`). La autenticación es la cookie de sesión de better-auth; su control de origen se aplica a peticiones con cookie, y su rate limit solo en producción, en memoria y por `x-forwarded-for` (sin cabecera, un cubo compartido por ruta).

| Método    | Ruta (tras `/api/auth`)                                                                                                                         | Sesión | Estado en este proyecto                                                         | Riesgo               |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------- | -------------------- |
| POST      | `/sign-in/email`                                                                                                                                | No     | Activa (3 cada 10 s en producción)                                              | F-IAM-005            |
| POST      | `/sign-out`                                                                                                                                     | Cookie | Activa                                                                          | -                    |
| GET, POST | `/get-session`                                                                                                                                  | Cookie | Activa; devuelve el token de sesión                                             | -                    |
| GET       | `/token`                                                                                                                                        | Cookie | Activa; emite el JWT                                                            | -                    |
| GET       | `/jwks`                                                                                                                                         | No     | Activa; necesaria para verificar el JWT                                         | -                    |
| POST      | `/request-password-reset`                                                                                                                       | No     | Activa (3 por minuto en producción)                                             | -                    |
| GET       | `/reset-password/:token`                                                                                                                        | No     | Activa; redirige al frontend                                                    | F-IAM-001            |
| POST      | `/reset-password`                                                                                                                               | Token  | Activa; sin política de complejidad                                             | F-IAM-002, F-IAM-003 |
| POST      | `/change-password`                                                                                                                              | Cookie | Activa; sin política ni auditoría (reproducido, 200)                            | F-IAM-006            |
| POST      | `/update-user`                                                                                                                                  | Cookie | Activa; cambia el nombre; `role`, `status`, `iesId`, `studentId` no escribibles | F-IAM-006            |
| GET       | `/list-sessions`                                                                                                                                | Cookie | Activa; incluye el token de cada sesión propia                                  | -                    |
| POST      | `/revoke-session`, `/revoke-sessions`, `/revoke-other-sessions`, `/update-session`                                                              | Cookie | Registradas; no ensayadas                                                       | -                    |
| POST      | `/verify-password`                                                                                                                              | Cookie | Registrada; no ensayada                                                         | -                    |
| POST      | `/sign-up/email`                                                                                                                                | No     | Deshabilitada (`disableSignUp`, 400)                                            | -                    |
| POST      | `/change-email`                                                                                                                                 | Cookie | Deshabilitada (400)                                                             | -                    |
| POST, GET | `/delete-user`, `/delete-user/callback`                                                                                                         | Cookie | `delete-user` deshabilitada (404)                                               | -                    |
| POST, GET | `/send-verification-email`, `/verify-email`                                                                                                     | Varía  | Registradas; sin envío de verificación configurado; no ensayadas                | -                    |
| POST, GET | `/sign-in/social`, `/callback/:id`, `/link-social`, `/unlink-account`, `/list-accounts`, `/account-info`, `/refresh-token`, `/get-access-token` | Varía  | Registradas; no hay proveedores sociales configurados; no ensayadas             | -                    |
| GET       | `/reference`, `/open-api/generate-schema`                                                                                                       | No     | Solo si `NODE_ENV` no es `production`                                           | F-SEC-05             |
| GET       | `/ok`, `/error`                                                                                                                                 | No     | Activas                                                                         | -                    |
