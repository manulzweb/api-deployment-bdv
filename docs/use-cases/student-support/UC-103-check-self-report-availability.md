# UC-103 Consultar disponibilidad del autorreporte

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado contra el código; las pruebas se leyeron, no se ejecutaron.

- **ID:** UC-103
- **Actores:** STUDENT
- **Permiso:** `self-report:fill`
- **Precondiciones:** Cuenta vinculada a becario e IES; sesión JWT vigente.

## Escenarios

### Disponible

- **Given** una ventana abierta, versión puntuada y becario activo
- **When** consulta
- **Then** recibe AVAILABLE con el formulario sin puntajes

### Ya enviado

- **Given** un envío en la ventana
- **When** consulta
- **Then** recibe ALREADY_SUBMITTED con la tendencia

### Calendario solapado

- **Given** dos ventanas abiertas
- **When** consulta
- **Then** recibe 409

## Endpoints

- `GET /api/v1/self-report-availability`

Contrato y flujos: [funcionalidad](../../features/student-support/self-report-submission.md).
