# UC-100 Consultar el banco de preguntas

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado contra el código; las pruebas se leyeron, no se ejecutaron.

- **ID:** UC-100
- **Actores:** ADMIN
- **Permiso:** `self-report:configure`
- **Precondiciones:** Banco cargado; sesión JWT vigente.

## Escenarios

### Feliz

- **Given** un ADMIN autenticado
- **When** pide el banco
- **Then** recibe 200 con preguntas paginadas, opciones y puntajes

### Sin permiso

- **Given** un usuario de otro rol
- **When** pide el banco
- **Then** recibe 403

### No existe

- **Given** un ADMIN
- **When** pide una pregunta inexistente
- **Then** recibe 404

## Endpoints

- `GET /api/v1/self-report-questions`
- `GET /api/v1/self-report-questions/{id}`

Contrato y flujos: [funcionalidad](../../features/student-support/self-report-forms.md).
