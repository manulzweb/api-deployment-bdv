# Huecos de cobertura

> Documentado sobre `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

Análisis estático por referencias desde las pruebas; no es un informe de cobertura.

## Plataforma

| Área                                    | Hueco                                     | Criticidad |
| --------------------------------------- | ----------------------------------------- | ---------- |
| `AuditInterceptor`                      | ninguna prueba lo referencia              | alta       |
| Validación de arranque (`app.setup.ts`) | comodín CORS, `TRUST_PROXY_HOPS` inválido | media      |
| Seguridad de producción                 | HSTS y cookies `__Host-` sin aserciones   | media      |
| Límites de `/api/auth/*`                | sin prueba                                | alta       |
| Módulo de correo                        | validación SMTP sin prueba                | media      |
| `poolLimits` / `DatabasePool`           | sin prueba                                | baja       |
| `watch-tenants.ts`                      | sin prueba                                | media      |
| Imagen `runtime` con base migrada       | sin prueba                                | media      |

## Por módulo

| Módulo              | Observación                                                                       |
| ------------------- | --------------------------------------------------------------------------------- |
| `dashboard`         | sin unitarias ni e2e; solo lo referencia una prueba de integración de seguimiento |
| `alert-actions`     | una unitaria e integración de alertas; sin e2e                                    |
| `reports`           | unitarias y un único caso de integración; sin e2e                                 |
| `password-recovery` | sin unitarias; cubierto por e2e                                                   |
| `notifications`     | barrido cubierto solo por reglas, detección e integración                         |

Los huecos de reglas de negocio de cada dominio están en sus documentos de funcionalidad.
