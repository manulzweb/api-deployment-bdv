# UC-138 — Custodiar un archivo privado

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- Actores: Sistema
- Permisos: no aplica (interno)
- Precondiciones: Raíz escribible
- Endpoint(s): ninguno propio
- Funcionalidad: [Almacenamiento privado de archivos](../../features/condonation/file-storage.md)

## Escenarios

**Feliz**

- Given una referencia válida
- When se escribe
- Then queda con permisos 0600

**Traversal**

- Given un segmento ".."
- When se opera
- Then se rechaza

**Sobrescritura**

- Given un nombre existente
- When se escribe
- Then falla sin reemplazar
