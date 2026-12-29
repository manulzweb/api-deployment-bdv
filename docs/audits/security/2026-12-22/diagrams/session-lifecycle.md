# Diagrama: ciclo de vida de la sesión

> **CONFIDENCIAL.** Documento de una auditoría de seguridad autorizada. Uso restringido al equipo del proyecto y a quienes éste autorice. No contiene secretos ni datos personales. Los valores por defecto de duración y cookie son los de better-auth y **no se verificaron en ejecución**.
>
> Versiones: `main` @ `4c8631c`, `origin/develop` @ `f967dee`.

## 1. Estados de la sesión

_Diagrama retirado de esta copia. La versión original está en el historial de Git (`605cb1b`)._

## 2. Secuencia de revocación con caché (solo develop)

_Diagrama retirado de esta copia. La versión original está en el historial de Git (`605cb1b`)._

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
