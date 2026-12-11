# Especificación de beneficiarios (HU-06)

## Requisitos

- Alta individual con nombre, documento, correo, teléfono, colegio de origen, IES, programa, semestre, fecha de ingreso y cohorte.
- Listado con búsqueda, filtros (`iesId`, `programId`, `status`, `cohortYear`) y paginación.
- Edición parcial de nombre, correo, teléfono, colegio y fecha de ingreso.
- Cambio de estado con `status`, `reason` y `effectiveDate`.
- Estados provisionales: `ACTIVE`, `DEFERRED`, `SUSPENDED`, `BENEFIT_LOST`, `WITHDRAWN`, `GRADUATED`, `CONDONED`.
- Todas las rutas exigen `students:manage`.
- El alcance institucional se aplica sin importar los filtros del cliente.

## Criterios de aceptación

- Entrada no válida o con campos desconocidos: `400`.
- Sin sesión: `401`. Sin permiso: `403`.
- Entrada válida: `501` mientras la persistencia esté pendiente.
