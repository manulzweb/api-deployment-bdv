# UC-050 Provisionar la cuenta de estudiante

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado por lectura de código; las pruebas no se ejecutaron.

- **ID:** UC-050
- **Actores:** Sistema, Estudiante
- **Permisos:** Sin permiso propio (efecto de UC-040, UC-043 y UC-049)
- **Precondiciones:** Correo libre.
- **Endpoints:** Sin endpoint propio
- **Funcionalidad:** [Cuentas](../../features/beneficiaries/student-accounts.md)

## Escenarios

### Feliz

- **Given** un alta confirmada
- **When** termina el commit
- **Then** se envía un enlace de 48 h al correo vigente

### Correo cambiado

- **Given** la dirección cambió antes del envío
- **When** llega el turno
- **Then** no se envía a la dirección anterior

### Fallo de correo

- **Given** SMTP no responde
- **When** se intenta enviar
- **Then** queda un log y el alta se conserva
