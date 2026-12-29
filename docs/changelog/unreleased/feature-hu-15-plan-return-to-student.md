# feature/hu-15-plan-return-to-student

- El operador pasa a ser el intermediario de un plan rechazado (HU-15). Estados nuevos en `CondonationPlanStatus`: `RETURNED` (devuelto al estudiante) y `CORRECTED` (corregido por el estudiante).
- `POST /api/v1/condonation-plans/:id/return` (`IES_OPERATOR`) y `POST /api/v1/condonation-plans/:id/submit-correction` (`STUDENT`), ambos con `observations` obligatorio y registro en la bitácora.
- Un estudiante ve un plan `REJECTED` como `IN_REVIEW`, sin observaciones y sin contar ese rechazo en `rejectionCount`, hasta que el operador lo devuelve: detalle, listado, filtros y panel.
- Un estudiante no sube evidencias a un plan `REJECTED` o `CORRECTED` (409).
- **Cambio de contrato:** crear y corregir planes (`POST` y `PATCH /condonation-plans`) exige `plan:edit`; un estudiante recibe 403.
- Migración de las IES `20261228120000_condonation_plan_return`: añade los dos valores al enum. Requiere `npm run db:migrate:tenants`.
