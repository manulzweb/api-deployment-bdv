# Diagrama: ciclo de vida de la sesión

> **CONFIDENCIAL.** Documento de una auditoría de seguridad autorizada. Uso restringido al equipo del proyecto y a quienes éste autorice. No contiene secretos ni datos personales. Los valores por defecto de duración y cookie son los de better-auth y **no se verificaron en ejecución**.
>
> Versiones: `main` @ `4c8631c`, `origin/develop` @ `f967dee`.

## 1. Estados de la sesión

```mermaid
stateDiagram-v2
  [*] --> Creada: login con cuenta ACTIVE
  Creada --> Activa: cookie HttpOnly, duracion por defecto de la libreria No verificado
  Activa --> Activa: refresh emite JWT de 10 min, cada peticion revalida sesion y usuario
  Activa --> Revocada: logout
  Activa --> Revocada: ADMIN pone al usuario INACTIVE y se borran sus sesiones
  Activa --> Revocada: reset de contrasena solo en develop
  Activa --> Vigente_tras_reset: reset de contrasena en main no revoca ID-002
  Activa --> Expirada: expiresAt alcanzado y capa 3 devuelve 401
  Vigente_tras_reset --> Revocada: logout o expiracion
  Revocada --> [*]
  Expirada --> [*]
```

## 2. Secuencia de revocación con caché (solo develop)

```mermaid
sequenceDiagram
  participant A as ADMIN
  participant U as UsersService
  participant R as Redis seguridad
  participant DB as PostgreSQL
  participant I1 as Instancia 1
  participant I2 as Instancia 2
  A->>U: PATCH /users/id/status INACTIVE
  U->>R: changing() anuncia el cambio antes de escribir
  alt Redis responde
    R-->>U: ok, version incrementada
  else Redis falla o cortacircuitos abierto
    U->>I1: marca stale solo en la instancia local
    Note over I2: DX-009 la instancia 2 puede servir cache hasta 5 min
  end
  U->>DB: cambia estado y borra sesiones en la misma transaccion
  I1->>DB: siguiente peticion lee estado real
  I2->>R: lee cache, version vigente o entrada antigua segun el caso
```

## 3. Eventos y tiempos

| Evento                   | `main`                                                                                                                    | `develop`                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| JWT                      | 10 min, renovable con la cookie                                                                                           | Igual                                                                                                    |
| Sesión (cookie)          | Por defecto de la librería (7 días deslizantes, No verificado), sin tope absoluto ni de inactividad ni límite de sesiones | Sin cambios reportados                                                                                   |
| Caché de contexto        | No existe                                                                                                                 | 30 s ociosos, 5 min máximo, renovable, acotada por `session.expiresAt`                                   |
| Cambio de rol o IES      | Efectivo de inmediato (se lee de la BD)                                                                                   | Efectivo de inmediato si pasa por `changing()`; el estado de la IES y del beneficiario no pasan (DV-020) |
| Reset de contraseña      | No revoca sesiones                                                                                                        | Revoca                                                                                                   |
| `change-password` nativo | `revokeOtherSessions` depende del cliente                                                                                 | Igual                                                                                                    |
| Reactivar usuario        | No restaura sesiones                                                                                                      | Igual                                                                                                    |

Hallazgos relacionados: ID-002, ID-007, ID-009, ID-013, ID-016, API-013, DX-009, DX-010, DV-020. Detalle en `../session-management.md`.
