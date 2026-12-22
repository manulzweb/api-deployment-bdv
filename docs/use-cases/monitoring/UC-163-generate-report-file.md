# UC-163 · Generar el archivo del informe

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: Sistema
- Permisos: ninguno (proceso interno o cualquier autenticado)
- Precondiciones: Exportación `PENDING` disponible.
- Funcionalidad: [Generación en segundo plano de informes XLSX](../../features/monitoring/report-generation.md)

## Escenarios

### Feliz

- **Given** solicitante con acceso
- **When** el worker la toma
- **Then** `READY`, auditoría y correo

### Fallo transitorio

- **Given** error de base
- **When** se genera
- **Then** vuelve a `PENDING` con espera

### Acceso perdido

- **Given** usuario inactivado
- **When** se genera
- **Then** `FAILED` sin correo

## Endpoints

Sin endpoint: proceso interno.
