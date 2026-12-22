# feature/condonation-closure

- Reapertura del cierre de condonación (CP-T009): `POST /api/v1/condonation-plans/:id/reopen` con `reason` obligatorio, solo `ADMIN` y `SUPERVISOR`. La causa del egresado vuelve de `CONDONATION` a `GRADUATION` (el estado sigue en `GRADUATED`), se añade una fila al historial de estados y la bitácora, todo en la misma transacción. Sin acta abierta responde 409.
- Anulación de planes: `POST /api/v1/condonation-plans/:id/annul` con `reason` obligatorio (`ADMIN`, `SUPERVISOR`). Cualquier plan que no esté `COMPLETED` pasa a `ANNULLED`, pierde el semáforo y deja de bloquear el cierre y de contar como plan activo (hallazgo N-3). Nuevo estado `ANNULLED` en `CondonationPlanStatus`.
- El cierre ya no se bloquea por planes `ANNULLED`; sigue exigiendo que los demás estén `COMPLETED`.
- Acta de cierre en la tabla `condonation_closures` (quién cerró, cuándo, motivo, horas ejecutadas y comprometidas, evidencias aceptadas, y quién reabrió, cuándo y por qué). `GET /:id/closure` solo devuelve el acta abierta y añade `completedHours`, `committedHours` y `acceptedEvidences`.
- Cierre y reapertura son comparar-y-fijar sobre la causa del egresado, bajo el bloqueo por beneficiario; un índice único parcial garantiza una sola acta abierta por beneficiario.
- Migración de las IES `20261222120000_condonation_closure_and_annulment`: valor `ANNULLED`, tabla `condonation_closures` y traspaso de las actas existentes desde el historial de estados.
- Pruebas: unitarias del servicio y de las reglas de transición; la integración (`test/condonation-plans.integration-spec.ts`) cubre reapertura, anulación y carreras (requiere Docker).
