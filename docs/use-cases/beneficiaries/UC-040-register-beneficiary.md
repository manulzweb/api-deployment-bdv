# UC-040 Registrar beneficiario

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado por lectura de código; las pruebas no se ejecutaron.

- **ID:** UC-040
- **Actores:** ADMIN, IES_OPERATOR
- **Permisos:** `students:manage`
- **Precondiciones:** IES con esquema y programa activo.
- **Endpoints:** `POST /api/v1/beneficiaries`
- **Funcionalidad:** [Registro](../../features/beneficiaries/registration.md)

## Escenarios

### Feliz

- **Given** un programa activo de la IES del alcance
- **When** envía datos válidos
- **Then** recibe 201 con estado `ACTIVE`, se crea la cuenta y se audita

### Documento duplicado

- **Given** un documento registrado en cualquier IES
- **When** lo envía de nuevo
- **Then** 409 sin escrituras

### Fuera de alcance

- **Given** un operador de otra IES
- **When** registra en una IES ajena
- **Then** 404

### Programa inactivo

- **Given** un programa inactivo
- **When** registra
- **Then** 409
