# UC-140 · Calcular riesgo automáticamente

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: Sistema
- Permisos: ninguno (proceso interno o cualquier autenticado)
- Precondiciones: Existe un trabajo en `risk_jobs` o una escritura que evalúa en línea.
- Funcionalidad: [Motor de cálculo de riesgo](../../features/monitoring/risk-engine.md)

## Escenarios

### Feliz

- **Given** un beneficiario seguido con datos en un periodo abierto
- **When** el worker toma su trabajo
- **Then** se guardan 5 evaluaciones, se sincroniza la alerta y se borra el trabajo

### Sin cambios

- **Given** un cálculo idéntico al vigente
- **When** se reprocesa
- **Then** no se insertan filas

### Fallo

- **Given** una fuente que provoca error
- **When** el cálculo falla 5 veces
- **Then** el trabajo queda aparcado (`failed_at`)

## Endpoints

Sin endpoint: proceso interno.
