# UC-048 Revisar libro de importación

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado por lectura de código; las pruebas no se ejecutaron.

- **ID:** UC-048
- **Actores:** ADMIN, IES_OPERATOR
- **Permisos:** `students:manage`
- **Precondiciones:** Libro XLSX con la plantilla.
- **Endpoints:** `POST /api/v1/beneficiaries/import/validate`
- **Funcionalidad:** [Importación](../../features/beneficiaries/bulk-import.md)

## Escenarios

### Feliz

- **Given** un libro válido
- **When** lo envía a revisión
- **Then** 200 con filas que se rechazarían, sin escrituras

### Plantilla incorrecta

- **Given** faltan cabeceras
- **When** lo envía
- **Then** 400

### Saturación

- **Given** dos subidas en curso
- **When** envía otra
- **Then** 429 con `Retry-After`
