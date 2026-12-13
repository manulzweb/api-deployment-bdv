# Tareas de beneficiarios

- [x] BEN-T001: Esquemas de alta, edición, consulta y estado.
- [x] BEN-T002: Controlador y Swagger.
- [x] BEN-T003: Permiso `students:manage`.
- [x] BEN-T004: Pruebas de esquemas y e2e.
- [ ] BEN-T005: Tabla `beneficiaries` y DAO. Parcial: entidad `Beneficiary` y DAO abstracto `BeneficiaryDao` (con control de estado concurrente); falta `PrismaBeneficiaryDao`, bloqueado por la infraestructura compartida del esquema de cada IES. Hoy se enlaza `PendingBeneficiaryDao` (`501`).
- [x] BEN-T010: `BeneficiaryMapper`.
- [ ] BEN-T006: Alcance por IES con `ScopeService`. Parcial: aplicado en el servicio y en la carga masiva; verificado en e2e para alta, listado e importación; consulta, edición y cambio de estado fuera del alcance solo en unitarias hasta que exista la persistencia.
- [ ] BEN-T007: Reglas de transición de estado. Parcial: matriz de la sección 5.1 implementada y probada; pendientes la reversión de `BENEFIT_LOST`, la política de mismo estado y los efectos de `effectiveDate`.
- [ ] BEN-T008: Carga masiva. Parcial: lector XLSX endurecido, validación de filas, caso de uso y controlador propuesto (sin registrar en el módulo); pendientes la aprobación del contrato, la política de fallo parcial y la persistencia (hoy una fila válida responde `501`).
- [ ] BEN-T009: Auditoría de cambios. Parcial: el servicio audita en `TransactionRunner.run`, pero los adaptadores actuales no persisten ni son atómicos; falta `studentId` en el puerto.
