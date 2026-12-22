# feature/ies-delegation

- `PATCH /ies/:id` y `POST /ies` aceptan `delegatesGradingModel` (solo ADMIN, `IES_CONFIGURE`); el cambio queda en la bitácora dentro de la misma transacción que el resto de la edición de la IES.
- Un `IES_OPERATOR` con la delegación activa puede asignar versiones publicadas a su propia IES; sin delegación recibe 403, y sobre otra IES, 404. El operador no puede editar el campo (403).
- El puerto `GradingModelAvailability` queda conectado entre `ies` y `grading-models` sin ciclos (`AssignedGradingModelAvailability`).
- Pruebas unitarias y e2e de la delegación (`ies.service.spec.ts`, `grading-models.spec.ts`, `ies.e2e-spec.ts`, `grading-models.e2e-spec.ts`). Cierra GM-T013, IES-T010 e IES-T011.
