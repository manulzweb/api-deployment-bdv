# UC-164 · Expirar archivos de informes

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: Sistema
- Permisos: ninguno (proceso interno o cualquier autenticado)
- Precondiciones: Exportaciones `READY` antiguas.
- Funcionalidad: [Generación en segundo plano de informes XLSX](../../features/monitoring/report-generation.md)

## Escenarios

### Feliz

- **Given** terminada hace 24 h o más
- **When** corre el worker
- **Then** `EXPIRED` y el archivo borrado del volumen

## Endpoints

Sin endpoint: proceso interno.
