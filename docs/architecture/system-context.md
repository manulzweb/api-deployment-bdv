# Contexto del sistema (C4 nivel 1)

> Rama documentada: `feature/mvp-pendientes` · Commit: `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Actores

Los cuatro roles están en [`common/enums`](../../app/src/common/enums/index.ts#L13).

| Actor                     | Alcance            | Descripción                                         |
| ------------------------- | ------------------ | --------------------------------------------------- |
| `ADMIN`                   | Global             | Personal de la Secretaría                           |
| `SUPERVISOR`              | Global             | Personal de la Secretaría que supervisa el programa |
| `IES_OPERATOR`            | Su IES             | Personal de una institución                         |
| `STUDENT`                 | Su propio registro | Becario                                             |
| Operador de base de datos | Fuera de la API    | Ejecuta migraciones y `risk:policy`                 |

No hay registro público (`disableSignUp`). Los permisos de cada rol están en `PERMISSIONS_BY_ROLE`.

## Sistemas externos

| Sistema       | Relación                                                                                                                                                               | Evidencia                                                     |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Frontend web  | Único cliente previsto: CORS limitado a `TRUSTED_ORIGINS` (fuera de producción, también localhost). Los correos enlazan a `FRONTEND_URL`. No está en este repositorio. | [`app.setup.ts`](../../app/src/app.setup.ts#L150)             |
| Servidor SMTP | Recuperación de contraseña, invitación, plazos, alertas, recordatorios y reportes. Sin `SMTP_HOST` fuera de producción los mensajes no se envían.                      | [`mail.module.ts`](../../app/src/modules/mail/mail.module.ts) |

No se encontraron en `app/src` integraciones con otros servicios (sin proveedor de identidad externo, almacenamiento en la nube, antivirus ni mensajería).

## Diagrama

Diagrama: [contexto del sistema](../diagrams/alcaldia/1-contexto.md).
