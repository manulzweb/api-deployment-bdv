# UC-044 Corregir matrícula

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado por lectura de código; las pruebas no se ejecutaron.

- **ID:** UC-044
- **Actores:** ADMIN
- **Permisos:** `students:manage` y rol `ADMIN`
- **Precondiciones:** Programa activo de la misma IES.
- **Endpoints:** `PATCH /api/v1/beneficiaries/{id}`
- **Funcionalidad:** [Actualización](../../features/beneficiaries/update.md)

## Escenarios

### Feliz

- **Given** un motivo y un semestre válido
- **When** corrige programa o semestre
- **Then** 200 y auditoría con motivo

### Rol no autorizado

- **Given** un IES_OPERATOR
- **When** intenta corregir
- **Then** 403

### Sin motivo

- **Given** una corrección sin `reason`
- **When** la envía
- **Then** 400

### Programa ajeno

- **Given** un programa de otra IES
- **When** lo asigna
- **Then** 404
