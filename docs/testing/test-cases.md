# Casos de prueba de plataforma

> Documentado sobre `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

Las reglas de cada dominio están en [reglas de negocio](../business/business-rules.md). Aquí solo los transversales.

## Existentes

| Área                 | Archivo                                                                                                            | Qué cubre                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| CSRF                 | [`csrf.e2e-spec.ts`](../../app/test/e2e/identity/csrf.e2e-spec.ts)                                                 | token válido, ausente, de otro navegador y alterado                        |
| CORS y arranque      | [`app.e2e-spec.ts`](../../app/test/e2e/infrastructure/app.e2e-spec.ts)                                             | sesión sin CSRF, CSP fuera de producción, orígenes locales y de producción |
| Límite de peticiones | [`throttle.e2e-spec.ts`](../../app/test/e2e/identity/throttle.e2e-spec.ts)                                         | cuentas separadas, petición 101 rechazada, recuperación de cuota           |
| Health               | [`health.e2e-spec.ts`](../../app/test/e2e/infrastructure/health.e2e-spec.ts)                                       | `200` sin autenticación                                                    |
| Imagen               | [`app.integration-spec.ts`](../../app/test/integration/infrastructure/app.integration-spec.ts)                     | arranque en producción sin Swagger                                         |
| Concurrencia         | [`concurrency-limit.interceptor.spec.ts`](../../app/src/common/interceptors/concurrency-limit.interceptor.spec.ts) | 429, liberación de permisos, configuración inválida                        |
| Utilidades           | specs de `app/src/common/`                                                                                         | `Location`, eventos, fechas, auditoría, errores, XLSX, ZIP, paginación     |
| Migraciones          | [`tenants.integration-spec.ts`](../../app/test/integration/institutions/tenants.integration-spec.ts)               | esquemas de IES y `migrate-tenants.ts`                                     |

## Recomendados

| ID        | Given                                                                              | When                                        | Then                                                  |
| --------- | ---------------------------------------------------------------------------------- | ------------------------------------------- | ----------------------------------------------------- |
| TC-PLT-01 | una ruta `@Auditable` y un escritor de bitácora que falla                          | la operación tiene éxito                    | la respuesta se conserva y el fallo queda en el log   |
| TC-PLT-02 | una ruta con motivo obligatorio                                                    | se envía un motivo de 4 caracteres          | responde 400 y no se ejecuta el servicio              |
| TC-PLT-03 | `NODE_ENV=production` sin `TRUSTED_ORIGINS`                                        | arranca la aplicación                       | el arranque falla                                     |
| TC-PLT-04 | `COOKIE_SECRET` de 31 caracteres                                                   | arranca la aplicación                       | el arranque falla                                     |
| TC-PLT-05 | `TRUSTED_ORIGINS=*`                                                                | arranca la aplicación                       | el arranque falla                                     |
| TC-PLT-06 | `TRUST_PROXY_HOPS=-1`                                                              | arranca la aplicación                       | el arranque falla                                     |
| TC-PLT-07 | `BETTER_AUTH_SECRET` corto o `DATABASE_URL` ausente                                | se lee la configuración                     | se lanza un error con la variable                     |
| TC-PLT-08 | producción sin `SMTP_HOST`, o con usuario sin contraseña                           | se crea el módulo de correo                 | el arranque falla                                     |
| TC-PLT-09 | producción                                                                         | se pide cualquier ruta                      | hay HSTS y las cookies CSRF usan `__Host-` y `Secure` |
| TC-PLT-10 | 6 solicitudes de recuperación por `/api/auth/request-password-reset` en producción | se envían en un minuto                      | se aplica un límite equivalente al de `/api/v1`       |
| TC-PLT-11 | varios intentos fallidos de login desde una IP                                     | superan el umbral acordado                  | responde 429                                          |
| TC-PLT-12 | una base recién migrada en producción                                              | se ejecuta el procedimiento de alta inicial | existe un `ADMIN` que puede entrar                    |
| TC-PLT-13 | `TENANT_WATCH_INTERVAL_SECONDS=0`                                                  | arranca el migrador                         | falla con un mensaje claro                            |
| TC-PLT-14 | un fallo de migración en una pasada                                                | llega la siguiente                          | el migrador sigue vivo y reintenta                    |
| TC-PLT-15 | un error de CSRF y un error de better-auth                                         | se comparan con `ApiError`                  | cumplen el esquema publicado                          |
