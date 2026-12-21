# UC-024 — Registrar programa académico

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **Actores:** ADMIN
- **Permisos:** ies:configure
- **Precondiciones:** La IES existe.

## Escenarios

### Alta

- **Given** una IES existente
- **When** el ADMIN registra un programa
- **Then** recibe 201 con active=true

### Duplicado

- **Given** mismo nombre y jornada en la IES
- **When** lo registra
- **Then** recibe 409

### IES inexistente

- **Given** un iesId desconocido
- **When** lo registra
- **Then** recibe 404

## Endpoints

- `POST /api/v1/programs`

Detalle: [funcionalidad](../../features/institutions/program-management.md).
