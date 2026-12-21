# Errores de la API

> Documentado sobre `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

## RFC 9457

**No se usa.** No hay `application/problem+json`, ni campos `type`, `title`, `detail` o `instance`, ni filtro de excepciones propio (no existe `@Catch` ni `useGlobalFilters` en `app/src`). Se usa el formato por defecto de NestJS.

## Formato `ApiError`

[`api-error.schema.ts`](../../app/src/common/schemas/api-error.schema.ts): `statusCode` (entero, 400 o más), `message` (texto o lista), `error?`, `errorCode?`. OpenAPI lo asigna a todas las respuestas 4xx documentadas ([`openapi-errors.ts`](../../app/src/config/openapi-errors.ts)); las 5xx no se documentan.

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": ["limit: Too big: expected number to be <=100"]
}
```

En validación, cada elemento es `<ruta.del.campo>: <mensaje de Zod>`.

## Formas reales

| Origen                                                          | Estado    | Cuerpo                                                                                                                  |
| --------------------------------------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------- |
| Excepción de NestJS con mensaje                                 | 4xx       | `{"message","error","statusCode"}`                                                                                      |
| `new NotFoundException()` (fuera de alcance)                    | 404       | `{"message":"Not Found","statusCode":404}`                                                                              |
| Sin credenciales                                                | 401       | `{"message":"Unauthorized","statusCode":401,"errorCode":"missing_credentials"}`                                         |
| Cuenta mal configurada                                          | 401       | añade `error` y `errorCode` = `misconfigured_account`                                                                   |
| Permiso insuficiente                                            | 403       | `{"message":"Forbidden","statusCode":403}`                                                                              |
| CSRF                                                            | 403       | `{"statusCode":403,"code":"INVALID_CSRF_TOKEN","message":"Invalid or missing CSRF token"}` (usa `code`, no `errorCode`) |
| Límite de peticiones                                            | 429       | `{"statusCode":429,"message":"ThrottlerException: Too Many Requests"}` con `Retry-After`                                |
| Concurrencia de subidas                                         | 429       | `message`: `Too many uploads are being processed. Try again later.`                                                     |
| better-auth (`/auth/login`, `refresh`, `logout`, `/api/auth/*`) | 4xx       | formato propio de better-auth, con `message` y `code`, sin `statusCode` (p. ej. `ACCOUNT_INACTIVE`)                     |
| Importación de beneficiarios                                    | 400       | incluye detalle por fila en `errors`; ver el [contrato de beneficiarios](beneficiaries.md)                              |
| JSON mal formado / cuerpo demasiado grande                      | 400 / 413 | formato `statusCode` y `message`                                                                                        |
| Excepción no controlada                                         | 500       | `{"statusCode":500,"message":"Internal server error"}`                                                                  |

`ApiError` se publica con `additionalProperties: false`, por lo que las formas con `code`, `errors` o sin `statusCode` no lo cumplen. La forma del error de better-auth depende de la biblioteca y no se comprobó en ejecución.

## Códigos

| Código | Uso                                                                                                                                 |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| 400    | Validación, motivo ausente o regla de entrada                                                                                       |
| 401    | JWT ausente, inválido o vencido; sesión cerrada; cuenta inactiva                                                                    |
| 403    | Sin permiso, ruta sin declaración o CSRF                                                                                            |
| 404    | No existe o fuera de alcance                                                                                                        |
| 409    | Duplicado (`conflictOnDuplicate`, P2002), regla de base de datos (`conflictOnDatabaseRule`: `P0001`, `23514`) o estado no permitido |
| 413    | Archivo o cuerpo demasiado grande                                                                                                   |
| 429    | Límite de peticiones o de concurrencia                                                                                              |
| 500    | Error interno                                                                                                                       |

`specs/api.md` menciona `501`; ningún código de `app/src` lanza `NotImplementedException`.
