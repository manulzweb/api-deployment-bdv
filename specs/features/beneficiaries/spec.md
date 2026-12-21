# Especificación de beneficiarios (HU-06)

## Requisitos

- Alta individual con nombre, documento, correo (máximo 254 caracteres), teléfono, sexo, colegio de origen, IES, programa, semestre, fecha de ingreso y cohorte.
- Campo `sex`: `FEMALE`, `MALE`, `OTHER` o `NOT_REPORTED`. En el alta es opcional y, si falta, vale `NOT_REPORTED`. En la edición es opcional y no tiene valor por defecto, para no inventar un cambio. En la carga masiva la columna `sex` es opcional. El listado lo acepta como filtro.
- Validación previa por XLSX en `POST /api/v1/beneficiaries/import/validate`, con campo `file`. Devuelve filas válidas y errores sin guardar registros, cuentas, historial, bitácora, tokens ni invitaciones. Aplica las mismas reglas que la importación, incluida la IES cuyo esquema aún no existe (`NOT_FOUND`). La importación vuelve a validar los datos al confirmar, porque pueden haber cambiado.
- Carga masiva por XLSX (contrato, plantilla y seguridad del archivo en [import.md](import.md)): `POST /api/v1/beneficiaries/import`, campo `file`, máximo 2 MiB y 1000 filas, primera hoja, cabeceras en la fila 1; en documentos o correos repetidos (sin distinguir mayúsculas) gana la primera fila válida y las demás se rechazan con `DUPLICATE_IN_FILE`. Cada fila se registra con las reglas del alta individual.
- Listado con búsqueda literal (los comodines `%` y `_` no actúan), filtros (`iesId`, `programId`, `status`, `sex`, `cohortYear`, `inactiveOnly`) y paginación.
- Grupos de estado del filtro (contrato vigente con el frontend; no se cambia sin confirmarlo): `status=WITHDRAWN` o `status=BENEFIT_LOST` devuelven ambos estados, y `status=GRADUATED` o `status=CONDONED` también devuelven ambos. Los demás estados filtran por sí solos.
- El programa debe estar activo y el semestre no puede superar su duración. El alta lo comprueba antes de la transacción y otra vez dentro de ella, leyendo el programa con `FOR SHARE`: una desactivación simultánea espera a que termine el alta o el alta la ve y responde `409`. Nunca queda un beneficiario nuevo en un programa que ya estaba desactivado.
- El alta crea la cuenta del estudiante (`STUDENT`, sin contraseña) en la misma transacción y después le envía la invitación para elegirla. El correo no puede estar en uso por otra cuenta: `409`, o fila rechazada con `EMAIL_IN_USE` en la carga masiva. Al editar el nombre o el correo, la cuenta también cambia en la misma transacción. Si la cuenta o la bitácora fallan, no se guarda nada.
- La edición bloquea la fila del beneficiario hasta el final de la transacción: dos ediciones simultáneas se aplican una tras otra, y cada una audita como valor anterior el que dejó la otra.
- La invitación se envía después del commit y nunca deshace un alta: si el correo falla, el estudiante pide un enlace nuevo con la recuperación de contraseña.
- Cambio de correo: si la dirección cambia de verdad (no solo sus mayúsculas), en la misma transacción de la edición se pone `emailVerified` en `false`, se borran los enlaces pendientes de la cuenta (invitación de HU-21 y recuperación de HU-24, que comparten el token `reset-password:` de better-auth) y se cierran sus sesiones, como al cambiar el estado de la cuenta. Si la edición falla, nada de eso ocurre. Después del commit, si el estudiante aún no tiene contraseña, recibe una invitación nueva en el correo nuevo; si ya la tiene, entra con ella y el correo nuevo. Las invitaciones de HU-06 (alta y cambio de correo) se emiten con la cuenta bloqueada (`FOR SHARE`) y solo si su dirección sigue vigente: un cambio anterior descarta la invitación vieja (el cambio envía la suya) y un cambio simultáneo espera a que termine y luego revoca el enlace creado. Se emiten como máximo 2 a la vez, para no ocupar el pool de conexiones durante una carga masiva. Queda fuera la recuperación de contraseña de HU-24 (ver [decisions.md](decisions.md#dependencias-de-otras-historias)). El funcionamiento interno de better-auth no cambia. Un beneficiario sin cuenta (registro histórico) cambia su correo sin crearla.
- Se pueden editar los datos personales. Solo el administrador puede corregir el semestre o cambiar de programa en la misma IES mediante `PATCH /beneficiaries/:id`. Debe incluir un `reason`. El destino debe estar activo y admitir el semestre. Se conserva el historial de fichas previas.
- Cambio de estado con `status`, `reason` y `effectiveDate`.
- Estados: `ACTIVE`, `DEFERRED`, `SUSPENDED`, `BENEFIT_LOST`, `WITHDRAWN`, `GRADUATED`, `CONDONED`. Todo beneficiario nuevo empieza en `ACTIVE`.
- Las transiciones válidas son `ACTIVE` → `DEFERRED`, `SUSPENDED`, `GRADUATED` o `WITHDRAWN`, `DEFERRED` → `ACTIVE`, `SUSPENDED` → `ACTIVE` o `BENEFIT_LOST` y la transición de `GRADUATED` a `CONDONED` se reserva al cierre administrativo del plan con acta. La reversión de `BENEFIT_LOST` vuelve al estado de origen `SUSPENDED`. La reactivación exige una decisión aparte. Los estados `WITHDRAWN` y `CONDONED` son finales.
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
- Carga masiva: `400` sin archivo o con un libro no válido, `413` por encima de 2 MiB, `429` con `Retry-After` si la instancia ya atiende 2 cargas (validación e importación suman), `200` con el informe. Solo un documento duplicado (`ALREADY_REGISTERED`) o una IES o programa inexistente o fuera del alcance (`NOT_FOUND`) rechazan una fila; cualquier otro error, incluido otro conflicto, detiene la importación.
- Programa inactivo o IES cuyo esquema aún no existe: `409`. Semestre mayor que la duración del programa: `400`. En la carga masiva rechazan solo su fila (`NOT_FOUND` e `INVALID_ROW`).

## Directorios

El filtro `inactiveOnly=true` excluye activos antes de paginar. `sortBy` admite `institution`, `program`, `semester` y `cohortYear`, con `direction` ascendente o descendente. Los empates se resuelven por nombre e identificador.
