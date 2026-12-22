# feature/risk-initial

- Beneficiarios: `BeneficiariesService` publica `beneficiary.registered` (alta manual o por carga masiva) y `beneficiary.status-changed` después del commit. Sin cambios en la API ni en `docs/openapi.json`.
- Seguimiento: nuevo `BeneficiaryEventsListener`. Con un periodo abierto, el alta abre la ficha con el modelo del programa o de la IES, y la ficha encola el riesgo inicial `NO_DATA` («Sin información») sin sustituir un riesgo calculado.
- Seguimiento: `SUSPENDED`, `WITHDRAWN` y `GRADUATED` cierran la ficha pendiente de los periodos abiertos sin escribir notas; `ACTIVE` la devuelve a corrección. Idempotente, transaccional y con bitácora.
- Migración de esquema de IES `20261222090000_close_sheets_of_inactive_beneficiaries`: la ficha de quien no está `ACTIVE` puede cerrarse con notas pendientes. Requiere `scripts/migrate-tenants.ts`.
- Specs: BEN-T012 y PER-T013 marcadas (PER-T013 ya existía); contrato de eventos en `specs/features/beneficiaries/decisions.md`.
