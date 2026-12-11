# Especificación de periodos académicos (HU-05)

## Requisitos

- El ADMIN crea periodos con código único, fechas de inicio y fin, fecha límite de notas y ventanas de cortes y autorreportes.
- Estado inicial: `SCHEDULED`.
- Reglas de fechas: `startDate < gradeDeadline <= endDate`; cada ventana empieza antes de terminar y cabe en el periodo.
- Abrir un periodo publica `academic-period.opened`.
- El ADMIN amplía el plazo de una IES con motivo; la fecha nueva es posterior al plazo vigente.
- El periodo se cierra para toda la plataforma o para una IES.
- Un periodo cerrado se reabre con motivo y solo con `period:reopen`.
- `canWriteGrades({ periodId, iesId }, date?)` indica si una IES puede cargar notas.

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
- Cerrar dos veces para la misma IES: `409`.
- Un operador solo cierra el periodo de su IES.
- Las transiciones, ampliaciones y cierres quedan en la bitácora.
