# refactor/beneficiary-statuses

- El beneficiario pasa de siete estados a cuatro, por decisión de negocio (David): `ACTIVE`, `SUSPENDED` (Suspendido / Congelado), `WITHDRAWN` (Retirado / Perdió el beneficio) y `GRADUATED` (Egresado / Condonado).
- Lo que distinguía los estados anteriores queda como causa del estado (`BeneficiaryStatusCause`): `SUSPENSION`, `DEFERRAL`, `WITHDRAWAL`, `BENEFIT_LOSS`, `GRADUATION` y `CONDONATION`. Se guarda en `beneficiaries.status_cause` y en cada fila de `beneficiary_status_history.cause`, con un `CHECK` que solo admite las causas de cada estado.
- Migración de tenant `20261221220000_merge_beneficiary_statuses`: convierte los datos y el historial (`DEFERRED`→`SUSPENDED`/`DEFERRAL`, `BENEFIT_LOST`→`WITHDRAWN`/`BENEFIT_LOSS`, `CONDONED`→`GRADUATED`/`CONDONATION`) en una sola transacción.
- Contrato de la API: `PATCH /beneficiaries/:id/status` exige `cause` en todo estado salvo `ACTIVE`; las respuestas de beneficiario incluyen `statusCause`; el filtro `status` ya no agrupa estados; la constancia de cierre de condonación responde `status: "GRADUATED"` y `cause: "CONDONATION"`. `docs/openapi.json` regenerado.
- Transiciones: `ACTIVE` → `SUSPENDED`, `WITHDRAWN` (retiro) o `GRADUATED`; `SUSPENDED` → `ACTIVE` o `WITHDRAWN`; la pérdida del beneficio solo sigue a una suspensión. De `WITHDRAWN` solo sale la reversión de la pérdida (UC-046); el retiro voluntario y `GRADUATED` son finales.
- El cierre de condonación ya no cambia el estado: mantiene `GRADUATED` y cambia la causa a `CONDONATION`. Planes y evidencias rechazan al condonado por su causa.
- Seguridad (F-BEN-011): un `IES_OPERATOR` ya no puede registrar la pérdida del beneficio ni el egreso manual (`403`); egresa solo por la promoción. El supervisor sigue limitado a la reversión.
- El riesgo y las alertas siguen a `ACTIVE` y `SUSPENDED` (los congelados siguen incluidos).
