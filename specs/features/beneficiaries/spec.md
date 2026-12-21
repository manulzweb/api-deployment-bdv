# Especificación de beneficiarios (HU-06)

## Requisitos

- Alta individual con nombre, documento, correo (máximo 254 caracteres), teléfono, colegio de origen, IES, programa, semestre, fecha de ingreso y cohorte.
- Validación previa por XLSX en `POST /api/v1/beneficiaries/import/validate`, con campo `file`. Devuelve filas válidas y errores sin guardar registros. La importación vuelve a validar los datos al confirmar.
- Carga masiva por XLSX (contrato, plantilla y seguridad del archivo en [import.md](import.md)): `POST /api/v1/beneficiaries/import`, campo `file`, máximo 2 MiB y 1000 filas, primera hoja, cabeceras en la fila 1; en documentos o correos repetidos (sin distinguir mayúsculas) gana la primera fila válida y las demás se rechazan con `DUPLICATE_IN_FILE`. Cada fila se registra con las reglas del alta individual.
- Listado con búsqueda, filtros (`iesId`, `programId`, `status`, `cohortYear`) y paginación.
- El programa debe estar activo y el semestre no puede superar su duración.
- El alta crea la cuenta del estudiante (`STUDENT`, sin contraseña) en la misma transacción y después le envía la invitación para elegirla. El correo no puede estar en uso por otra cuenta: `409`, o fila rechazada con `EMAIL_IN_USE` en la carga masiva. Al editar el nombre o el correo, la cuenta también cambia.
- Se pueden editar los datos personales. Solo el administrador puede corregir el semestre o cambiar de programa en la misma IES mediante `PATCH /beneficiaries/:id`. Debe incluir un `reason`. El destino debe estar activo y admitir el semestre. Se conserva el historial de fichas previas.
- Cambio de estado con `status`, `reason` y `effectiveDate`.
- Estados: `ACTIVE`, `DEFERRED`, `SUSPENDED`, `BENEFIT_LOST`, `WITHDRAWN`, `GRADUATED`, `CONDONED`. Todo beneficiario nuevo empieza en `ACTIVE`.
- Las transiciones válidas son `ACTIVE` → `DEFERRED`, `SUSPENDED`, `GRADUATED` o `WITHDRAWN`, `DEFERRED` → `ACTIVE`, `SUSPENDED` → `ACTIVE` o `BENEFIT_LOST` y `GRADUATED` → `CONDONED`. La reversión de `BENEFIT_LOST` vuelve al estado de origen `SUSPENDED`. La reactivación exige una decisión aparte. Los estados `WITHDRAWN` y `CONDONED` son finales.
- Las consultas requieren `students:view`. El registro, la edición y la importación requieren `students:manage`. Para revertir la pérdida se exige `benefit:reverse` (administrador o supervisor). Las demás transiciones requieren `students:manage`.
- El alcance institucional se aplica sin importar los filtros del cliente.
- El número de documento es único en todas las IES (`public.beneficiary_index`).
- La IES del beneficiario la resuelve la capa de datos desde el índice, nunca la petición.

## Criterios de aceptación

- Entrada no válida o con campos desconocidos: `400`.
- Sin sesión: `401`. Sin permiso: `403`.
- Beneficiario, IES o programa inexistente, o fuera del alcance del usuario: `404`.
- Un operador que filtra el listado por otra IES recibe una página vacía.
- Documento ya registrado en cualquier IES, transición de estado no permitida (incluido pedir el mismo estado, de forma provisional) o estado cambiado por otra petición: `409`.
- Carga masiva: `400` sin archivo o con un libro no válido, `413` por encima de 2 MiB, `200` con el informe. Solo un documento duplicado (`ALREADY_REGISTERED`) o una IES o programa inexistente o fuera del alcance (`NOT_FOUND`) rechazan una fila; cualquier otro error, incluido otro conflicto, detiene la importación.
- Programa inactivo o IES cuyo esquema aún no existe: `409`. Semestre mayor que la duración del programa: `400`. En la carga masiva rechazan solo su fila (`NOT_FOUND` e `INVALID_ROW`).

## Directorios

El filtro `inactiveOnly=true` excluye activos antes de paginar. `sortBy` admite `institution`, `program`, `semester` y `cohortYear`, con `direction` ascendente o descendente. Los empates se resuelven por nombre e identificador.
