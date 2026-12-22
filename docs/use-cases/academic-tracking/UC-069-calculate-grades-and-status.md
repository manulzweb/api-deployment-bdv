# UC-069 Calcular notas, estado y advertencias

Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- **ID:** UC-069
- **Actores:** Sistema
- **Permisos:** `no aplica (interno)`
- **Precondiciones:** Versión de modelo cargada.
- **Endpoint(s):** Sin endpoint
- **Funcionalidad:** [grade-calculation](../../features/academic-tracking/grade-calculation.md)

## Escenarios

### Final

- **Given** todos los componentes enviados
- **When** se calcula
- **Then** nota final, normalizada y `PASSED` o `FAILED`

### Parcial en riesgo

- **Given** estimada bajo el umbral
- **When** se calcula
- **Then** `AT_RISK`

### Caída brusca

- **Given** caída mayor al 20 % del rango
- **When** se envía el corte
- **Then** advertencia `SHARP_GRADE_DROP`
