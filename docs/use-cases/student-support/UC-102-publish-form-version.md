# UC-102 Publicar una versión del formulario

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado contra el código; las pruebas se leyeron, no se ejecutaron.

- **ID:** UC-102
- **Actores:** ADMIN
- **Permiso:** `self-report:configure`
- **Precondiciones:** Banco cargado; sesión JWT vigente.

## Escenarios

### Feliz

- **Given** preguntas del banco con sus dependencias
- **When** el ADMIN las habilita
- **Then** se crea la versión activa, se audita y responde 201

### Condicional sin padre

- **Given** solo la pregunta condicional
- **When** la habilita
- **Then** 400 y nada se guarda

### Concurrencia

- **Given** otra publicación simultánea
- **When** ambas eligen el mismo número
- **Then** una recibe 409

## Endpoints

- `POST /api/v1/self-report-forms`

Contrato y flujos: [funcionalidad](../../features/student-support/self-report-forms.md).
