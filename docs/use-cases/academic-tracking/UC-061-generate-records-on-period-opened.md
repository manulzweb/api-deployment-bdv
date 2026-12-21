# UC-061 Generar fichas al abrir un periodo

Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- **ID:** UC-061
- **Actores:** Sistema
- **Permisos:** `no aplica (evento interno)`
- **Precondiciones:** Se publica `academic-period.opened`.
- **Endpoint(s):** Sin endpoint
- **Funcionalidad:** [record-creation](../../features/academic-tracking/record-creation.md)

## Escenarios

### Lote

- **Given** IES con modelo asignado y beneficiarios activos
- **When** se abre el periodo
- **Then** se crean y auditan las fichas faltantes

### IES no escribible o sin modelo

- **Given** una IES cerrada
- **When** se procesa el lote
- **Then** no se crean sus fichas

### Fallo de una IES

- **Given** error en su transacción
- **When** se procesa el lote
- **Then** se registra en el log y las demás continúan
