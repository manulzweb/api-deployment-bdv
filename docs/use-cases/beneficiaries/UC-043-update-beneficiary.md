# UC-043 Actualizar datos del beneficiario

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado por lectura de código; las pruebas no se ejecutaron.

- **ID:** UC-043
- **Actores:** ADMIN, IES_OPERATOR
- **Permisos:** `students:manage`
- **Precondiciones:** Beneficiario accesible.
- **Endpoints:** `PATCH /api/v1/beneficiaries/{id}`
- **Funcionalidad:** [Actualización](../../features/beneficiaries/update.md)

## Escenarios

### Feliz

- **Given** un beneficiario accesible
- **When** cambia el teléfono
- **Then** 200 y auditoría `UPDATE`

### Cambio de correo

- **Given** una cuenta sin contraseña
- **When** cambia el correo
- **Then** se revocan accesos y se reinvita

### Correo en uso

- **Given** un correo de otra cuenta
- **When** lo asigna
- **Then** 409

### Cuerpo vacío

- **Given** ningún campo
- **When** envía `{}`
- **Then** 400
