# UC-150 · Detectar cortes y autorreportes faltantes

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: Sistema
- Permisos: ninguno (proceso interno o cualquier autenticado)
- Precondiciones: IES con esquema y periodo `OPEN`.
- Funcionalidad: [Barrido de registros faltantes](../../features/monitoring/missing-record-alerts.md)

## Escenarios

### Feliz

- **Given** plazo vencido y corte obligatorio sin enviar
- **When** corre el barrido
- **Then** se abre una alerta por causa

### Resuelto

- **Given** el corte ya enviado
- **When** corre el barrido
- **Then** la alerta se cierra

### Fallo de una IES

- **Given** un esquema que falla
- **When** corre el barrido
- **Then** se registra el error y siguen las demás

## Endpoints

Sin endpoint: proceso interno.
