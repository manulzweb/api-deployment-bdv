# Especificación de periodos académicos (HU-05)

## Requisitos

- El ADMIN crea periodos con código único, fechas de inicio y fin, fecha límite de notas y ventanas de cortes y autorreportes.
- Estado inicial: `SCHEDULED`.
- Reglas de fechas: `startDate < endDate < gradeDeadline`; cada ventana empieza antes de terminar y cabe en el periodo.
- Una ventana de autorreporte que ya tiene respuestas no se puede renombrar ni quitar (`409`): la unicidad del envío usa su nombre. Sus fechas sí se pueden cambiar.
- Cada semestre comparte un periodo entre IES. Cada corte se identifica por su número, modelo e institución opcional. Al consultar o notificar se prioriza la excepción de la IES, después el calendario del modelo asignado y finalmente las fechas comunes.
- Abrir un periodo publica `academic-period.opened`. Con ese evento, cada operador activo recibe un correo con las ventanas de los cortes y la fecha límite ordinaria; un fallo del correo no impide abrir.
- El ADMIN amplía el plazo de una IES con motivo; la fecha nueva es posterior al plazo vigente.
- El ADMIN cierra el periodo para toda la plataforma. Para una IES, el operador solicita el cierre y el ADMIN lo aprueba o lo rechaza con motivo.
- Un periodo cerrado se reabre con motivo y una fecha límite de notas futura (`endDate` opcional), y solo con `period:reopen`.
- `canWriteGrades({ periodId, iesId }, date?)` indica si una IES puede cargar notas: periodo `OPEN`, IES sin cierre propio y fecha dentro del plazo efectivo (la ampliación si es posterior al cierre ordinario).
- Las fechas aceptan ISO 8601 con o sin hora.

## Transiciones

- `SCHEDULED` → `OPEN`
- `OPEN` → `CLOSED`
- `CLOSED` → `OPEN` (reapertura con motivo)

Las demás se rechazan.

## Criterios de aceptación

- Código duplicado: `409`.
- Fechas incoherentes: `400`.
- Transición no permitida: `409`.
- Editar fechas de un periodo cerrado: `409`.
- Ampliar el plazo de un periodo cerrado: `409`.
- Fecha de ampliación no posterior al plazo vigente: `400`.
- Aprobar o rechazar sin solicitud pendiente, solicitar dos veces o actuar sobre una IES ya cerrada: `409`.
- Cerrar el periodo, o aprobar el cierre de una IES, con fichas sin cerrar de estudiantes `ACTIVE`: `409` con la cantidad pendiente. El cierre global no cuenta las IES que ya cerraron.
- También impide el cierre un estudiante `ACTIVE` sin ficha que se registró antes de la fecha límite de notas (la general o la ampliada de su IES). En un periodo reabierto no se exige, porque no se crean fichas solas.
- Un operador solo solicita el cierre de su IES y no puede aprobarlo: `403`.
- Reabrir con una fecha límite pasada: `400`.
- Las transiciones, ampliaciones y cierres quedan en la bitácora.
- Todo cambio de un periodo o de su cierre por IES bloquea la fila del periodo (`FOR NO KEY UPDATE`) antes de leerlo: dos a la vez van uno tras otro (el segundo recibe `409` si ya no procede) y esperan a las escrituras de fichas, notas, bienestar y promociones en curso, que bloquean el periodo con `FOR SHARE` (HU-12, D-9). No afecta a las claves foráneas.
