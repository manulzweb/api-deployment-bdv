# UC-023 — Activar IES al asignar modelo

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **Actores:** Sistema
- **Permisos:** ninguno (interno)
- **Precondiciones:** IES en DRAFT.

## Escenarios

### Activación

- **Given** una IES en DRAFT
- **When** se le asigna un modelo publicado
- **Then** pasa a ACTIVE y se audita

### Repetición

- **Given** una IES ya ACTIVE
- **When** se vuelve a notificar
- **Then** no cambia

### IES inexistente

- **Given** un id sin IES
- **When** se notifica
- **Then** falla con NotFoundException

## Endpoints

Ninguno: operación interna.

Detalle: [funcionalidad](../../features/institutions/ies-automatic-activation.md).
