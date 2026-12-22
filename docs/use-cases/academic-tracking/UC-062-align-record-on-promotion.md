# UC-062 Crear o alinear ficha por promoción

Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- **ID:** UC-062
- **Actores:** Sistema (promociones)
- **Permisos:** `no aplica (llamada interna)`
- **Precondiciones:** Promoción ejecutada con periodo destino.
- **Endpoint(s):** Sin endpoint propio
- **Funcionalidad:** [record-creation](../../features/academic-tracking/record-creation.md)

## Escenarios

### Creación

- **Given** el beneficiario promovido no tiene ficha
- **When** se ejecuta la promoción
- **Then** se crea en la misma transacción

### Alineación

- **Given** existe ficha `OPEN` con semestre anterior
- **When** se ejecuta la promoción
- **Then** cambia el semestre y se audita

### Sin modelo en destino implícito

- **Given** `requireAssignedModel=false`
- **When** no hay versión
- **Then** no se crea ficha
