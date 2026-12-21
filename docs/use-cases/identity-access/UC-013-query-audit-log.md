# UC-013 — Consultar bitácora

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: Administrador
- Permisos: `audit-log:view`
- Precondiciones: Admin autenticado.
- Endpoint: `GET /api/v1/audit-entries`
- Funcionalidad: [audit-log](../../features/identity-access/audit-log.md)

## Escenarios

### Consulta

- **Dado** registros existentes
- **Cuando** filtra por entidad y fechas
- **Entonces** recibe una página descendente

### Fechas invertidas

- **Dado** `dateFrom` posterior a `dateTo`
- **Cuando** consulta
- **Entonces** recibe 400

### Sin permiso

- **Dado** un operador
- **Cuando** consulta
- **Entonces** recibe 403
