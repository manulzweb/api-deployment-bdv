# Autorización

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Ver [roles y permisos](roles-permissions.md), [matriz por endpoint](endpoint-access-matrix.md) y el [diagrama](../architecture/diagrams/tecnico/seguridad.md#filtros-de-una-petición).

## Capas

| Capa | Qué comprueba                                                                                                                                         | Falla con              |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| 1-4  | JWT, sesión y usuario ([autenticación](authentication.md))                                                                                            | 401                    |
| 5    | `@RequirePermission` → [`AccessPolicy.has`](../../app/src/common/guards/access.policy.ts#L27); `@Can.Anyone()` o `@Public()`; sin decorador, denegado | 403                    |
| 6    | Alcance en el servicio con [`ScopeService`](../../app/src/modules/auth/services/scope.service.ts) o filtros derivados del usuario                     | 404                    |
| 7    | Reglas por rol y estado en el servicio                                                                                                                | 403 o 409              |
| 8    | Disparadores y restricciones de PostgreSQL                                                                                                            | 409 (donde se traduce) |

## IDOR / BOLA

- El patrón es: leer el registro de la base, derivar de él la IES y el estudiante, comprobar alcance. El `iesId` del cliente solo estrecha; el filtro se impone desde el usuario.
- Revisados con comprobación de alcance: becarios, fichas, bienestar, planes, evidencias, promociones, riesgo, alertas y acciones, autorreportes, informes (solo el solicitante, con el mismo rol e IES), dashboard, IES, programas, calendarios y asignaciones de modelos. No se encontró una ruta que entregue o modifique un registro ajeno.
- Los esquemas de cada IES se resuelven desde `public.ies`, nunca desde la petición, y el nombre se valida con `^ies_[a-z0-9_]{2,40}$` ([`tenant-prisma.service.ts`](../../app/src/database/tenant-prisma.service.ts)). El aislamiento es de aplicación: la base usa un único rol (F-DB-001).
- **Fuga de existencia:** en varias rutas el 404 de «inexistente» y de «ajeno» tienen mensajes distintos (F-TRK-001, F-BEN-002, F-GRP-009, F-INS-05, F-SEC-07). El alta e importación revelan si un documento o correo existe en cualquier IES (F-BEN-001).

## Escalamiento de privilegios

| Vector                                         | Resultado                                                                                                                             |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Enviar `role`, `iesId` o `status` en el cuerpo | Esquemas estrictos o que descartan campos; en better-auth son `input: false` (reproducido: `update-user` con `role` responde 400)     |
| Manipular el JWT                               | Firma EdDSA y rol leído de la base                                                                                                    |
| Cambiar el propio rol o quitar el último ADMIN | Bloqueado, con transacción y bloqueo de filas de administradores ([`users.service.ts`](../../app/src/modules/users/users.service.ts)) |
| Operador sobre el catálogo global de modelos   | 403 en el servicio                                                                                                                    |
| Operador sobre la cuenta de un estudiante      | Puede cambiar su correo y después recuperar la contraseña (F-SEC-04)                                                                  |
| Operadores de una IES inactiva                 | Conservan acceso (F-INS-04)                                                                                                           |
| Staff viendo bienestar sin `wellbeing:view`    | SUPERVISOR vía explicaciones de riesgo (F-MON-002)                                                                                    |

## Condiciones de carrera y atomicidad

Protegido: compare-and-set de estado de planes, bloqueo consultivo por beneficiario, `FOR UPDATE` en fichas, becarios y promociones, `FOR UPDATE SKIP LOCKED` en colas de riesgo e informes, índices únicos (P2002 a 409 donde se traduce) y disparadores.

Con huecos (análisis estático): edición de plan (F-CON-04), cierres y transiciones de periodo (F-INS-01, F-INS-06, F-DB-011), notas frente a cierre (F-DB-003), evaluaciones y excepciones (F-GRP-014, F-GRP-015), asignaciones (F-GRP-007), acciones sobre alertas (F-MON-011). No atómico: auditoría del interceptor (F-IAM-008), ejecución multi-IES (F-GRP-010), archivo frente a fila (F-DB-014) y efectos por eventos en memoria (F-INS-08).

## Separación de funciones

No se impone (F-GRP-008, F-CON-12).
