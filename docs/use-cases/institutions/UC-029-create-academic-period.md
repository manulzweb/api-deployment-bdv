# UC-029 — Registrar periodo académico

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **Actores:** ADMIN
- **Permisos:** ies:configure
- **Precondiciones:** Código libre.

## Escenarios

### Alta

- **Given** un calendario coherente
- **When** el ADMIN lo registra
- **Then** recibe 201 en SCHEDULED

### Calendario incoherente

- **Given** endDate anterior a startDate
- **When** lo registra
- **Then** recibe 400

### Código repetido

- **Given** un código existente
- **When** lo registra
- **Then** recibe 409

## Endpoints

- `POST /api/v1/academic-periods`

Detalle: [funcionalidad](../../features/institutions/academic-period-management.md).
