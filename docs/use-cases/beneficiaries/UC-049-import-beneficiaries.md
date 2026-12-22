# UC-049 Importar beneficiarios

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado por lectura de código; las pruebas no se ejecutaron.

- **ID:** UC-049
- **Actores:** ADMIN, IES_OPERATOR
- **Permisos:** `students:manage`
- **Precondiciones:** Libro XLSX con la plantilla.
- **Endpoints:** `POST /api/v1/beneficiaries/import`
- **Funcionalidad:** [Importación](../../features/beneficiaries/bulk-import.md)

## Escenarios

### Feliz

- **Given** filas válidas
- **When** importa
- **Then** 200 y cada fila registrada

### Filas rechazadas

- **Given** una fila duplicada
- **When** importa
- **Then** las demás se guardan y la fila figura en `rejected`

### Archivo grande

- **Given** más de 2 MiB
- **When** importa
- **Then** 413

### Fallo de infraestructura

- **Given** la base falla a mitad
- **When** importa
- **Then** 500; las filas previas quedan guardadas
