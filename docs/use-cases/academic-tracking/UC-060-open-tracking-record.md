# UC-060 Abrir ficha de seguimiento

Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- **ID:** UC-060
- **Actores:** Operador IES
- **Permisos:** `tracking-record:create`
- **Precondiciones:** Beneficiario `ACTIVE` de la IES, periodo escribible y modelo asignado.
- **Endpoint(s):** `POST /api/v1/tracking-records`
- **Funcionalidad:** [record-creation](../../features/academic-tracking/record-creation.md)

## Escenarios

### Apertura

- **Given** un beneficiario activo sin ficha
- **When** el operador envía beneficiario y periodo
- **Then** 201, ficha `OPEN` y `Location`

### Duplicada

- **Given** ya existe la ficha
- **When** repite la petición
- **Then** 409

### No activo o periodo no escribible

- **Given** beneficiario aplazado o periodo cerrado
- **When** envía la petición
- **Then** 409

### Fuera de alcance

- **Given** beneficiario de otra IES
- **When** envía la petición
- **Then** 404
