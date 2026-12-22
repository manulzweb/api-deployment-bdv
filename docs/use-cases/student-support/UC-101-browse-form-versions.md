# UC-101 Consultar versiones del formulario

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado contra el código; las pruebas se leyeron, no se ejecutaron.

- **ID:** UC-101
- **Actores:** ADMIN
- **Permiso:** `self-report:configure`
- **Precondiciones:** Sesión vigente; sesión JWT vigente.

## Escenarios

### Feliz

- **Given** un ADMIN
- **When** pide `active=true`
- **Then** recibe la versión vigente y si puntúa

### Filtro inválido

- **Given** un ADMIN
- **When** envía `active=yes`
- **Then** recibe 400

### No existe

- **Given** un ADMIN
- **When** pide una versión inexistente
- **Then** recibe 404

## Endpoints

- `GET /api/v1/self-report-forms`
- `GET /api/v1/self-report-forms/{id}`

Contrato y flujos: [funcionalidad](../../features/student-support/self-report-forms.md).
