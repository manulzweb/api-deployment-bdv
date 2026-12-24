# Estado del backend

Fecha: 22/12/2026. Rama: `improve-v2` (commit base `896714f`, sobre `develop`).

Este documento dice qué tenemos, qué no, qué funciona y qué no. Las pruebas automáticas dicen que el código hace lo que dice su especificación, no que funcione en producción. Por eso cada punto indica su nivel de evidencia.

## Cómo leerlo

| Marca | Significado                                                                                   |
| ----- | --------------------------------------------------------------------------------------------- |
| ✅    | Implementado y probado con pruebas unitarias y e2e.                                           |
| 🟡    | Implementado, pero sin probar en un entorno real (Postgres real, Docker, correo, despliegue). |
| ⚠️    | Parcial o con una limitación conocida.                                                        |
| ❌    | No existe.                                                                                    |

## Resumen

- El núcleo del backend existe y sus pruebas automáticas pasan: 22 módulos, 136 operaciones de API, 41 migraciones (23 públicas y 18 por IES).
- **No está listo para producción.** Lo que más pesa no es el código, sino que no se ha probado en un entorno real y que el CI no funciona (ver [Lo que no se ha podido verificar](#lo-que-no-se-ha-podido-verificar)).
- Los documentos `specs/requirements.md` y `specs/implementation-plan.md` están desactualizados: todavía marcan como pendientes (⬜) los autorreportes, el plan de condonación, el riesgo y los reportes, que ya están implementados.

## Qué tenemos y cómo está

| Módulo                                 | Estado | Qué hace y qué le falta                                                                                                                                                                                              |
| -------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Autenticación (`auth`)                 | ✅     | Login con better-auth, JWT firmado con EdDSA, roles y permisos, protección CSRF, límite de intentos por correo e IP. Falta MFA (doble factor) para ADMIN y SUPERVISOR.                                               |
| Usuarios (`users`)                     | ✅     | Alta con invitación, edición, desactivación (revoca sesiones) y protección del último administrador. Un operador puede cambiar el correo de un estudiante sin verificación.                                          |
| Recuperación de contraseña             | 🟡     | Enlace de un solo uso, revoca sesiones al restablecer. El correo sale en segundo plano. **El envío real con Gmail no se ha probado.**                                                                                |
| Bitácora (`audit`)                     | ⚠️     | Solo inserción, con filtros e historial por estudiante. La auditoría de usuarios va fuera de la transacción y falla en silencio. Las lecturas de datos sensibles no quedan completas en la bitácora.                 |
| IES, programas y periodos              | ✅     | Altas, edición, apertura, cierre, ampliación de plazos y solicitud de cierre por IES. Reabrir un periodo global no reabre las IES que ya lo cerraron.                                                                |
| Modelos de calificación                | ⚠️     | Plantillas M1-M4, borradores, publicación, asignación a IES y delegación por IES. Faltan nueva versión y herencia (BDV-004).                                                                                         |
| Beneficiarios                          | 🟡     | Alta, edición, carga masiva con aceptación por fila y 4 estados (`ACTIVE`, `SUSPENDED`, `WITHDRAWN`, `GRADUATED`) con una causa. **La migración de estados no se ha probado en un Postgres real.**                   |
| Seguimiento académico y promoción      | ✅     | Fichas dinámicas, cortes, cálculo de notas, promoción de semestre, excepciones aprobadas y graduación. Las fichas se abren al registrar y reaccionan a los cambios de estado.                                        |
| Autorreportes                          | ⚠️     | Formulario por ventanas, tendencia calculada y respuestas solo visibles para ADMIN y el propio estudiante. Faltan reglas de producto (comparación con la ventana anterior, recordatorios, pregunta condicional Q16). |
| Bienestar y proyecto de vida           | ⚠️     | Indicadores y entrevistas. El supervisor ya no ve valores ni observaciones. La integración con el motor de riesgo está bloqueada (BDV-010), y los datos no están cifrados en reposo.                                 |
| Evidencias y plan de condonación       | 🟡     | Planes, revisión, actividades, evidencias, cierre con acta, reapertura y anulación con motivo. **La migración de condonación no se ha probado en Postgres real.** Los filtros de PDF y DOCX se pueden eludir.        |
| Riesgo y alertas                       | ⚠️     | Motor de riesgo, alertas y acciones. **Los umbrales no están validados con el programa.**                                                                                                                            |
| Dashboard                              | ✅     | Una consulta de analíticas, con caché de 60 segundos si Redis está disponible.                                                                                                                                       |
| Reportes y exportaciones               | 🟡     | 4 reportes, cola propia en PostgreSQL, tope de 100.000 filas, archivo en un volumen privado y borrado al entregarlo, descargas auditadas. El libro de Excel se arma entero en memoria. No hay reporte en PDF.        |
| Correo (`mail`) y notificaciones       | 🟡     | Plantillas con escape de HTML, pool de conexiones SMTP, avisos de plazos, alertas y exportaciones. Sin probar con el proveedor real.                                                                                 |
| Redis                                  | ⚠️     | Implementado, opcional en silencio y con beneficio no medido. Todo el detalle está en [`estado de Redis`](22-12-2026-estado-de-redis.md).                                                                            |
| Almacenamiento de archivos (`storage`) | ✅     | Carpeta privada por IES, sin seguir enlaces simbólicos. No hay cuotas ni antimalware.                                                                                                                                |

## Qué funciona, con evidencia

Se ejecutaron esta sesión sobre `improve-v2`:

| Prueba                                                            | Resultado                                                                                                                    |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Typecheck, eslint, knip, `check:structure`, build, `openapi:lint` | Pasan.                                                                                                                       |
| Pruebas unitarias                                                 | 1.540 pasan y 3 fallan. Los 3 son de `local-file-storage.spec.ts` (enlaces simbólicos en Windows), un módulo que no se tocó. |
| Pruebas e2e                                                       | 206 de 206 pasan.                                                                                                            |
| Pruebas de integración (PostgreSQL real)                          | **No se ejecutaron.** Hay 17 archivos y todos necesitan Docker, que estaba apagado.                                          |

El código tiene 139 archivos de pruebas unitarias, 22 e2e y 17 de integración. El contrato de la API tiene 136 operaciones y coincide con `docs/openapi.json`.

## Lo que no se ha podido verificar

1. **Postgres real.** Las migraciones nuevas de esta sesión (estados, condonación, fichas, volumen de reportes) y todas las pruebas de integración no se han ejecutado contra una base real.
2. **El CI no funciona.** Desde el 19/12/2026 falla por un problema de pagos o límite de gasto de GitHub, y los trabajos ni arrancan. CodeQL, Gitleaks, Trivy, SonarQube y los tests no corren, y `main` sigue recibiendo merges. La **protección de ramas** tampoco se pudo comprobar.
3. **Correo real.** El envío con Gmail y el enlace de recuperación hay que probarlos a mano.
4. **Despliegue.** No se ha comprobado Dokploy, Traefik ni `docker compose` completo.
5. **Redis.** No se probó su caída en un entorno real, y nadie ha medido qué ahorra.

## Redis

Tiene su propio documento: [`estado de Redis`](22-12-2026-estado-de-redis.md). Resumen: está implementado, pero no hay evidencia de que hoy resuelva un problema real, y no está listo para producción.

## Lo que no existe

- **Seguridad:** MFA, cifrado en reposo de datos de bienestar, antimalware en archivos, cuotas de almacenamiento, TLS hacia Postgres y Redis, y alertas y métricas.
- **Privacidad:** registro de consentimiento, política de retención y supresión de datos, tratamiento específico de menores. No se verificó el cumplimiento de la Ley 1581 de 2012 con fuente oficial.
- **Funcional:** reporte en PDF, almacenamiento de archivos en la nube, nueva versión y herencia de modelos de calificación, usuarios iniciales y catálogo de condonación para producción.
- **Deuda técnica registrada:** `bullmq` y `exceljs` (cola y Excel de reportes). Ver `docs/audit/technical-debt.md`.

## Pendiente de decisión de producto

- Umbrales de riesgo y criterio para abrir y cerrar alertas.
- Quién registra la pérdida del beneficio. El diseño funcional no nombra al actor.
- Reglas de autorreportes (comparación con la ventana anterior, recordatorios, pregunta condicional Q16) y la escala de bienestar por programa.
- Si Redis queda como pieza obligatoria o se simplifica.

## Cambios de contrato que debe adoptar el frontend

- Estados del beneficiario: ahora son 4. El cambio de estado exige `cause`, y las respuestas traen `statusCause`.
- Condonación: nuevas rutas para reabrir y anular un plan, ambas con motivo, y el estado `ANNULLED`.
- Reportes: nuevo estado `DELIVERED` y respuesta 410 al descargar un reporte ya entregado.
- Seguimiento y riesgo: para el supervisor, `indicators` puede faltar y `observations` y `recommendations` llegan en `null`.

## Seguridad

La auditoría de seguridad está en [`docs/security-audit/`](../security-audit/README.md), con la versión del 22/12/2026. Su conclusión es **No apto** como postura de entrega: el CI no funciona y la protección de ramas no está verificada. No es un juicio de que el código sea inseguro. Cerrar su Fase 0 la lleva a "Apto con condiciones".

## Qué falta para considerarlo listo

1. Arreglar el CI y verificar la protección de ramas.
2. Ejecutar las pruebas de integración y las migraciones contra Postgres real.
3. Probar el correo y el despliegue completo con Docker.
4. Cerrar la Fase 0 de la auditoría.
5. Decidir lo pendiente de producto y la suerte de Redis.
