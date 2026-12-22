# Becarios

> Rama documentada: `feature/mvp-pendientes` · Commit: `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Registro de los beneficiarios, sus estados y la cuenta con la que acceden.

## Qué incluye

- Alta y edición individual, validación e importación desde Excel.
- Cambios de estado con historial y motivo (el permiso es `students:manage` o `benefit:reverse`).
- Creación de la cuenta de estudiante con invitación.

## Límites conocidos

- El riesgo inicial y los efectos de cambiar de estado sobre fichas y riesgo se describen y verifican en la documentación de la funcionalidad.
- Sin flujo de traslado entre IES.

## Documentación detallada

- [Funcionalidades](../../features/beneficiaries/)
- [Casos de uso](../../use-cases/beneficiaries/)
- [API](../../api/beneficiaries.md)
- [Diagrama de casos de uso](../../diagrams/use-cases/beneficiaries.puml)

[Volver a la visión general](../overview.md)
