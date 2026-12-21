# UC-014 — Registrar operación en bitácora

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: Sistema
- Permisos: No aplica
- Precondiciones: Operación con usuario identificado.
- Endpoint: no aplica (uso interno)
- Funcionalidad: [audit-log](../../features/identity-access/audit-log.md)

## Escenarios

### Registro

- **Dado** una operación auditable exitosa
- **Cuando** termina
- **Entonces** se inserta una fila con datos redactados

### Fallo al registrar

- **Dado** una inserción fallida en el interceptor
- **Cuando** ocurre tras el éxito
- **Entonces** la respuesta se entrega y solo queda un log

### Inmutabilidad

- **Dado** una fila existente
- **Cuando** se intenta modificar
- **Entonces** la base de datos lo rechaza
