# Especificación de IES (HU-01)

## Requisitos

- El ADMIN registra IES con nombre, NIT y datos de contacto.
- El NIT se guarda sin espacios y es único sin distinguir mayúsculas.
- Estado inicial: `DRAFT`. Estados: `DRAFT`, `ACTIVE`, `INACTIVE`.
- Un operador solo ve su IES; un estudiante recibe una lista vacía.
- El ADMIN edita nombre, NIT, contacto o estado; el `reason` queda en la bitácora.
- En el alta o en `PATCH /ies/:id`, el administrador puede habilitar o revocar `delegatesGradingModel`. El valor inicial es falso. Una delegación permite asignar versiones publicadas a la propia IES. La edición del catálogo sigue reservada al administrador.
- Pasar a `ACTIVE` exige un modelo de calificación publicado.
- Al publicarse el primer modelo de una IES en `DRAFT`, la IES pasa a `ACTIVE` sola; repetir el evento no tiene efecto.

## Criterios de aceptación

- NIT duplicado: `409`.
- IES inexistente o de otra IES: `404`.
- Pasar a `ACTIVE` sin modelo publicado: `409`.
- Cuerpo vacío o con campos desconocidos en `PATCH`: `400`.
- Crear y editar quedan en la bitácora.
