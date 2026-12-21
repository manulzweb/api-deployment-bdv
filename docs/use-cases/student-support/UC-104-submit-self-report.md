# UC-104 Enviar autorreporte

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado contra el código; las pruebas se leyeron, no se ejecutaron.

- **ID:** UC-104
- **Actores:** STUDENT
- **Permiso:** `self-report:fill`
- **Precondiciones:** Disponibilidad AVAILABLE; sesión JWT vigente.

## Escenarios

### Feliz

- **Given** respuestas válidas de la versión vigente
- **When** envía
- **Then** 201, se guarda con tendencia, auditoría y riesgo

### Respuestas inválidas

- **Given** una obligatoria visible sin responder
- **When** envía
- **Then** 400 y nada se guarda

### Duplicado

- **Given** un envío previo en la ventana
- **When** envía otra vez
- **Then** 409

### Fuera de ventana

- **Given** ninguna ventana abierta
- **When** envía
- **Then** 409

## Endpoints

- `POST /api/v1/self-reports`

Contrato y flujos: [funcionalidad](../../features/student-support/self-report-submission.md).
