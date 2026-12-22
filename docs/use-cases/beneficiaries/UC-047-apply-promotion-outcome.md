# UC-047 Aplicar el resultado de la promoción

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado por lectura de código; las pruebas no se ejecutaron.

- **ID:** UC-047
- **Actores:** Sistema (ejecución de promoción, ADMIN o IES_OPERATOR)
- **Permisos:** `promotion:run` en el dominio grading-promotion
- **Precondiciones:** Transacción de la IES abierta por la promoción.
- **Endpoints:** Sin endpoint propio (método de servicio)
- **Funcionalidad:** [Estados](../../features/beneficiaries/status-lifecycle.md)

## Escenarios

### Avance

- **Given** una promoción que sube de semestre
- **When** se ejecuta
- **Then** cambia `currentSemester` y audita `UPDATE`

### Graduación

- **Given** un beneficiario `ACTIVE` en el último semestre
- **When** se ejecuta
- **Then** pasa a `GRADUATED` con causa `GRADUATION`, aunque ejecute la promoción un IES_OPERATOR

### No activo

- **Given** un estado sin transición a `GRADUATED`
- **When** se intenta graduar
- **Then** 409 y la transacción revierte
