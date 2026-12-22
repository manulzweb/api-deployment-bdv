# UC-092 — Consultar excepciones

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **ID:** UC-092
- **Nombre:** Consultar excepciones
- **Actores:** Administrador, Supervisor, Operador IES
- **Permisos:** promotion:run, promotion:approve-exception o reports:view
- **Precondiciones:** Sesión válida.

## Escenarios

### Lista

- **Given** solicitudes existentes
- **When** se consultan
- **Then** solo las del alcance

### Ajena

- **Given** una solicitud de otra IES
- **When** un operador la abre
- **Then** recibe 404

## Endpoints

- `GET /api/v1/promotion-exceptions`
- `GET /api/v1/promotion-exceptions/{id}`

Funcionalidad: [promotion-exceptions](../../features/grading-promotion/promotion-exceptions.md)
