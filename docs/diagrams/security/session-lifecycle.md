# Ciclo de vida de la sesión

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Texto: [session-management.md](../../security/session-management.md).

```mermaid
stateDiagram-v2
  [*] --> Activa: login de cuenta ACTIVE
  Activa --> Activa: refresh emite un JWT nuevo
  Activa --> Cerrada: logout
  Activa --> Revocada: cuenta desactivada
  Activa --> Revocada: cambio de correo del estudiante
  Activa --> Vencida: caducidad
  Cerrada --> [*]
  Revocada --> [*]
  Vencida --> [*]
```

Restablecer la contraseña no produce ninguna transición (F-IAM-003). Un JWT emitido deja de aceptarse en cuanto su sesión sale de `Activa`.
