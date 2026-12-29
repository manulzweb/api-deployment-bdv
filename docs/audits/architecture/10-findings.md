# 10. Hallazgos

Resultado tras la revisión independiente: **0 P0, 8 P1, 17 P2 y 10 P3**, con las prioridades ajustadas después por el equipo (ver [16](16-review-validation.md)). «Confirmado» quiere decir comprobado leyendo el código; salvo ARCH-003, ninguno se ha reproducido en ejecución. Las horas son estimaciones de trabajo de una persona.

| Id       | Prioridad | Hallazgo                                                                                          | Horas                         |
| -------- | --------- | ------------------------------------------------------------------------------------------------- | ----------------------------- |
| ARCH-001 | P1        | El vigilante de universidades recrea las 19 vistas en cada pasada                                 | 3-5                           |
| ARCH-002 | P1        | Una universidad puede dejar sin vistas a todas, y el cierre cuenta 0 pendientes                   | 9-16                          |
| ARCH-003 | P1        | Las fichas de un periodo se generan una sola vez, en memoria y en una transacción por universidad | 8-14                          |
| ARCH-004 | P1        | La promoción escribe un semestre tomado de una evaluación antigua                                 | 3-5                           |
| ARCH-005 | P2        | El cierre y las alertas no ven a los estudiantes activos sin ficha                                | 4-6                           |
| ARCH-006 | P2        | Suspender y reactivar deja una ficha cerrada sin revisión                                         | 4-8                           |
| ARCH-007 | P1        | La copia de seguridad se detiene al primer error, no avisa y no se ha ensayado                    | 7-9 con aviso y ensayo        |
| ARCH-008 | P1        | El worker oculta errores de la cola y no tiene señal de salud                                     | 3-4                           |
| ARCH-009 | P2        | Hay dos formas de escribir la auditoría, y la de usuarios puede perderse                          | 8-14                          |
| ARCH-010 | P2        | Las rutas nativas `/api/auth/*` no pasan por los controles de Nest                                | 4-8                           |
| ARCH-011 | P2        | Tres filtros de alcance tratan a un estudiante como usuario global                                | 4-6                           |
| ARCH-012 | P2        | Los cambios de un plan de condonación leen el plan sin bloqueo                                    | 3-5                           |
| ARCH-013 | P2        | Operaciones que crecen con los datos tienen límites fijos sin medir                               | 4-8                           |
| ARCH-014 | P2        | El correo comparte sitio con el cálculo de riesgo y los avisos perdidos no se reintentan          | 2-4                           |
| ARCH-015 | P1        | Casi ninguna comprobación se ejecuta sola                                                         | 3-5                           |
| ARCH-016 | P2        | Reanudar una importación de beneficiarios no tiene pruebas                                        | 3-5                           |
| ARCH-017 | P2        | Promociones tiene pruebas unitarias débiles y ninguna prueba va de HTTP a PostgreSQL              | 17-25                         |
| ARCH-018 | P2        | Reabrir un periodo no avisa de las promociones ya ejecutadas                                      | 3-6                           |
| ARCH-019 | P2        | El tipo `Transaction` es `unknown`                                                                | 8-12                          |
| ARCH-020 | P2        | Las pruebas de arquitectura no cubren rutas ni dos direcciones                                    | 8-10                          |
| ARCH-021 | P2        | Operaciones, especificaciones comunes y registros de hallazgos contienen datos falsos             | 8-14                          |
| ARCH-022 | P2        | Tres intentos fallidos bloquean una cuenta desde cualquier lugar                                  | 4                             |
| ARCH-023 | P1        | ADMIN no tiene segundo factor                                                                     | 16-24 más frontend            |
| ARCH-024 | P2        | Los filtros de PDF y DOCX se pueden evitar, y no hay cuota ni antivirus                           | 4 (cuota) o 16-24 (antivirus) |
| ARCH-025 | P3        | Varios módulos escriben tablas de otros                                                           | 0-6                           |
| ARCH-026 | P3        | Se pide una segunda conexión dentro de una transacción                                            | 6-10                          |
| ARCH-027 | P2        | Carrera al cerrar un periodo y orden de bloqueos inverso                                          | 4-6                           |
| ARCH-028 | P3        | Detalles del montaje de módulos                                                                   | 4-8                           |
| ARCH-029 | P3        | El mismo ADMIN puede solicitar y aprobar                                                          | 3-4                           |
| ARCH-030 | P3        | Parada y reinicio de procesos                                                                     | 1-3                           |
| ARCH-031 | P3        | Buscar por id recorre todas las universidades                                                     | 1-2                           |
| ARCH-032 | P3        | Herramientas de prueba con huecos                                                                 | 3-6                           |
| ARCH-033 | P3        | Detalles menores de seguridad y configuración                                                     | 3-6                           |
| ARCH-034 | P3        | Eventos sin suscriptor y ficha abierta al graduar                                                 | 2-4                           |
| ARCH-035 | P3        | Mantenimiento de la documentación                                                                 | 3-4                           |

## P1

### ARCH-001. El vigilante de universidades recrea las 19 vistas en cada pasada

- **Categoría:** Persistencia / disponibilidad
- **Prioridad:** P1
- **Estado:** Corregido en la rama `fix/tenant-views`; falta medirlo con carga real
- **Confianza:** Alta
- **Registro previo:** Efecto nuevo; que las vistas se rehacen consta en docs/database/migrations.md
- **Archivos y líneas:** `app/scripts/migrate-tenants.ts:149`; `app/scripts/watch-tenants.ts:35-38`; `app/prisma/migrations/20261221190000_alert_action_views/migration.sql:45-47`; `app/src/modules/reports/dao/prisma-report-data.dao.ts:48-53`
- **Problema y evidencia técnica:** Cada 10 s se borran y crean todas las vistas `public.v_*`, aunque no haya nada pendiente. `DROP VIEW` exige bloqueo exclusivo. Un reporte mantiene abierta su lectura de `v_beneficiaries` hasta 10 min; el borrado espera detrás de él y las lecturas nuevas esperan detrás del borrado hasta fallar a los 15 s. El comentario de `watch-tenants.ts:9-10` dice que una pasada así solo lee; no es cierto.
- **Causa raíz:** La reconstrucción se trató como una reparación barata.
- **Impacto técnico:** Lecturas detenidas mientras se genera un reporte; posible interbloqueo con el panel.
- **Impacto en el negocio:** Listados, panel y seguimiento pueden congelarse a ratos.
- **Módulos afectados:** scripts, reports, beneficiaries, academic-tracking, dashboard, risk
- **Recomendación:** Rehacer solo si se migró algo o falta una vista esperada; fijar `lock_timeout` de 3 s y reintentar en la siguiente pasada.
- **Alternativa más sencilla:** Solo la condición, sin `lock_timeout`. Subir el intervalo no lo arregla.
- **Esfuerzo (horas, estimado):** 3-5
- **Riesgo del refactor:** Bajo
- **Criterios de aceptación:** Dos pasadas sin cambios conservan el identificador interno de las vistas; una vista borrada reaparece; una reconstrucción bloqueada desiste.
- **Pruebas necesarias:** Integración con esos tres casos.
- **Beneficio esperado:** Los reportes largos dejan de afectar a las demás lecturas.
- **Métrica:** Recreaciones de vistas por día; errores 57014 y 40P01.

### ARCH-002. Una universidad puede dejar sin vistas a todas, y el cierre cuenta 0 pendientes

- **Categoría:** Integridad / continuidad
- **Prioridad:** P1
- **Estado:** Corregido en la rama `fix/tenant-views`
- **Confianza:** Alta
- **Registro previo:** Amplía F-DB-004 y F-DB-005; la guarda del cierre es nueva
- **Archivos y líneas:** `app/scripts/migrate-tenants.ts:54,87-117,120-136`; `app/src/modules/academic-periods/dao/prisma-academic-period.dao.ts:142`
- **Problema y evidencia técnica:** Si una universidad tiene migraciones pendientes, también al registrarla, se borran las vistas de todas hasta terminar. Si la migración falla y los esquemas quedan con columnas distintas, la reconstrucción falla y no vuelve ninguna vista hasta la reparación manual. Mientras falte `v_tracking_records`, el cierre de periodo cuenta 0 fichas pendientes.
- **Causa raíz:** «Falta la vista» se interpreta como «todavía no hay universidades».
- **Impacto técnico:** Listas vacías, errores 500 en seguimiento y riesgo final sin encolar.
- **Impacto en el negocio:** Una universidad afecta a todas; un periodo podría cerrarse con fichas sin terminar.
- **Módulos afectados:** scripts, academic-periods, academic-tracking, risk
- **Recomendación:** (a) El cierre responde error si falta la vista y ya hay esquemas; (b) borrar vistas solo si un esquema ya migrado tiene pendientes; (c) apartar el esquema con migración fallida, registrarlo, avisar en listados, panel y reportes de que faltan sus datos y bloquear su cierre de periodo.
- **Alternativa más sencilla:** Solo (a): 1-2 h y elimina el riesgo de integridad.
- **Esfuerzo (horas, estimado):** 9-16
- **Riesgo del refactor:** Bajo-medio
- **Criterios de aceptación:** Cerrar sin vistas falla y el periodo sigue OPEN; registrar una universidad no oculta vistas; un esquema roto no afecta a los demás, y ningún total que lo excluya se presenta como completo.
- **Pruebas necesarias:** Integración sin la vista, y con esquemas de columnas distintas; reporte y panel con una universidad apartada.
- **Beneficio esperado:** Aislamiento operativo real entre universidades.
- **Métrica:** Segundos al día sin vistas.

### ARCH-003. Las fichas de un periodo se generan una sola vez, en memoria y en una transacción por universidad

- **Categoría:** Resiliencia
- **Prioridad:** P1
- **Estado:** Corregido en la rama `fix/tracking-generation`
- **Confianza:** Alta
- **Registro previo:** F-TRK-020, F-TRK-006, F-ARC-001, F-INS-08; la asignación tardía es nueva
- **Archivos y líneas:** `app/src/modules/academic-tracking/listeners/tracking-events.listener.ts:123,133,145-166`; `app/src/common/ports/in-process-event-publisher.ts:23-34`
- **Problema y evidencia técnica:** Con 3000 estudiantes tarda 4,4 s; con 4000 supera los 5 s y no crea ninguna ficha (medido en local). Solo queda un log. Los estudiantes de un programa sin modelo se omiten sin log, y asignar el modelo después no crea sus fichas.
- **Causa raíz:** Trabajo en segundo plano sin persistencia, lotes ni forma de repetirlo.
- **Impacto técnico:** Una universidad entera sin fichas; recuperación de una en una.
- **Impacto en el negocio:** No se pueden registrar notas al inicio del periodo.
- **Módulos afectados:** academic-tracking, academic-periods, grading-models
- **Recomendación:** Crear en lotes de unas 200 y que el worker revise cada cierto tiempo los periodos abiertos y genere las fichas que falten. El trabajo pendiente se deduce de PostgreSQL, así que se recupera solo tras un fallo y no depende del evento en memoria.
- **Alternativa más sencilla:** Lotes y una operación manual repetible. Los lotes solos no garantizan la recuperación. Una tabla de trabajos como `risk_jobs` queda para cuando la revisión periódica no baste.
- **Esfuerzo (horas, estimado):** 8-14
- **Riesgo del refactor:** Bajo
- **Criterios de aceptación:** 4000 estudiantes obtienen ficha; si el proceso muere a mitad, la siguiente revisión completa las que faltan sin duplicar; un modelo asignado tarde genera fichas.
- **Pruebas necesarias:** Integración con volumen e interrupción.
- **Beneficio esperado:** Desaparece el límite de tamaño y la pérdida silenciosa.
- **Métrica:** Estudiantes activos sin ficha por periodo abierto.

### ARCH-004. La promoción escribe un semestre tomado de una evaluación antigua

- **Categoría:** Corrección de datos
- **Prioridad:** P1
- **Estado:** Corregido en la rama `fix/promotion-semester`
- **Confianza:** Alta
- **Registro previo:** Amplía F-GRP-013; el retroceso es nuevo
- **Archivos y líneas:** `app/src/modules/promotions/rules/promotion-evaluator.rules.ts:428-436`; `app/src/modules/promotions/services/student-promotion.service.ts:94-121`; `app/src/modules/beneficiaries/services/beneficiary-promotion.service.ts:45-50`; `app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts:229-241`
- **Problema y evidencia técnica:** Al ejecutar se escribe «semestre de la evaluación + 1» sin compararlo con el actual. Casos: un ADMIN corrige el semestre tras el cierre y se pisa; dos periodos pendientes avanzan uno en vez de dos; una promoción tardía devuelve al estudiante de 5.º a 4.º.
- **Causa raíz:** La evaluación hace de propuesta y de fuente de verdad.
- **Impacto técnico:** Semestre perdido o rebajado, y copiado a la ficha siguiente.
- **Impacto en el negocio:** Avance o graduación equivocados, sin aviso.
- **Módulos afectados:** promotions, beneficiaries, academic-tracking
- **Recomendación:** Comparar semestres en la revisión previa (`promotion-selection.ts`) y actualizar solo si el semestre sigue siendo el evaluado; si no, 409 «vuelve a evaluar».
- **Alternativa más sencilla:** Solo la actualización condicional.
- **Esfuerzo (horas, estimado):** 3-5
- **Riesgo del refactor:** Bajo-medio: aparece un 409 nuevo que el frontend debe conocer
- **Criterios de aceptación:** Los tres casos responden 409 y no escriben nada.
- **Pruebas necesarias:** Integración por cada caso.
- **Beneficio esperado:** El avance académico deja de depender del orden de las operaciones.
- **Métrica:** Promociones cuyo semestre previo difiere del real = 0.

### ARCH-007. La copia de seguridad se detiene al primer error, no avisa y no se ha ensayado

- **Categoría:** Continuidad
- **Prioridad:** P1
- **Estado:** Confirmado
- **Confianza:** Alta
- **Registro previo:** Parcialmente conocido
- **Archivos y líneas:** `deploy/scripts/backup/backup.sh:5-9`; `deploy/scripts/backup/backup-db.sh:40,49`; `deploy/scripts/backup/upload.sh:17-20`
- **Problema y evidencia técnica:** Si falla `pg_dump` o el envío a otro sitio, no se copian las evidencias esa noche.
- **Causa raíz:** Pasos encadenados con `set -e`.
- **Impacto técnico:** Sin copia de archivos y sin aviso.
- **Impacto en el negocio:** Evidencias irrecuperables si después falla el disco.
- **Módulos afectados:** deploy, evidences
- **Recomendación:** Ejecutar ambas copias siempre y salir con error al final; avisar si la última copia es vieja; ensayar una restauración y fijar con la entidad cuántos datos se pueden perder (RPO) y cuánto puede durar la caída (RTO).
- **Alternativa más sencilla:** Dos líneas de cron.
- **Esfuerzo (horas, estimado):** 7-9 con aviso y ensayo
- **Riesgo del refactor:** Bajo
- **Criterios de aceptación:** Con un fallo provocado existe la copia de archivos y la salida es distinta de 0; la restauración funciona en un servidor de prueba y cumple el RPO y el RTO acordados.
- **Pruebas necesarias:** Sustitutos de `docker` y `rclone`.
- **Beneficio esperado:** Copias en las que se puede confiar.
- **Métrica:** Antigüedad de la última copia de cada tipo.

### ARCH-008. El worker oculta errores de la cola y no tiene señal de salud

- **Categoría:** Observabilidad
- **Prioridad:** P1
- **Estado:** Confirmado; P1 si hay procesos académicos críticos activos
- **Confianza:** Alta
- **Registro previo:** Parcialmente conocido
- **Archivos y líneas:** `app/src/worker/processors/background-worker.service.ts:72,80`; `app/src/database/queue/bull-job-queue.ts:69`; `deploy/compose/docker-compose.prod.yml:123-124`
- **Problema y evidencia técnica:** Los errores internos de BullMQ se descartan. Las caídas de conexión y los fallos de tareas sí se registran.
- **Causa raíz:** Manejadores de error vacíos.
- **Impacto técnico:** Redis lleno o sin permisos no deja rastro.
- **Impacto en el negocio:** Riesgo, alertas y reportes se retrasan sin que nadie lo sepa.
- **Módulos afectados:** worker, risk, deploy
- **Recomendación:** Registrar mensajes distintos y vigilar la tarea pendiente más antigua y las tareas de riesgo aparcadas.
- **Alternativa más sencilla:** Solo la línea de log (0,5 h).
- **Esfuerzo (horas, estimado):** 3-4
- **Riesgo del refactor:** Bajo
- **Criterios de aceptación:** Un error interno aparece en el log; un worker detenido se detecta.
- **Pruebas necesarias:** Emitir `error` en una prueba.
- **Beneficio esperado:** Fallos visibles antes que las quejas.
- **Métrica:** Antigüedad de la tarea pendiente más vieja.

### ARCH-015. Casi ninguna comprobación se ejecuta sola

- **Categoría:** Quality Gate
- **Prioridad:** P1
- **Estado:** Confirmado
- **Confianza:** Alta
- **Registro previo:** Parcial en F-PLT-009
- **Archivos y líneas:** `app/.husky/pre-push`; `app/vitest.config.coverage.ts`
- **Problema y evidencia técnica:** Con los workflows desactivados, solo corren el estilo de lo modificado, el formato del commit y los tipos.
- **Causa raíz:** Los controles están en workflows apagados.
- **Impacto técnico:** Las regresiones dependen de la memoria de alguien.
- **Impacto en el negocio:** Un error en notas puede llegar a `develop`.
- **Módulos afectados:** todos
- **Recomendación:** Tener la línea base antes del primer refactor: activar `quality-gate.yml` y exigirlo, con un mínimo de cobertura. Sin minutos de GitHub Actions, un runner dedicado y aislado de producción, con Docker para las pruebas de integración.
- **Alternativa más sencilla:** Añadir estructura y pruebas de arquitectura a pre-push, y un comando `verify`.
- **Esfuerzo (horas, estimado):** 3-5
- **Riesgo del refactor:** Bajo
- **Criterios de aceptación:** Un PR con una prueba rota no se puede unir.
- **Pruebas necesarias:** PR de ensayo.
- **Beneficio esperado:** Protege todo lo demás.
- **Métrica:** Uniones con todo en verde.

### ARCH-023. ADMIN no tiene segundo factor

- **Categoría:** Seguridad
- **Prioridad:** P1
- **Estado:** Ausencia confirmada; P1 antes de una exposición amplia a producción
- **Confianza:** Alta
- **Registro previo:** F-010 (22-12-2026)
- **Archivos y líneas:** `app/src/modules/auth/config/better-auth.config.ts:129-147`
- **Problema y evidencia técnica:** Basta la contraseña.
- **Causa raíz:** Fuera del alcance inicial.
- **Impacto técnico:** Un solo factor.
- **Impacto en el negocio:** Una contraseña robada abre todas las universidades.
- **Módulos afectados:** auth
- **Recomendación:** Extensión de dos factores para ADMIN y SUPERVISOR, con la recuperación de la cuenta definida antes.
- **Alternativa más sencilla:** Restringir el acceso por VPN.
- **Esfuerzo (horas, estimado):** 16-24 más frontend
- **Riesgo del refactor:** Medio
- **Criterios de aceptación:** No hay sesión ADMIN sin segundo factor.
- **Pruebas necesarias:** E2E.
- **Beneficio esperado:** Protege la cuenta más valiosa.
- **Métrica:** Cuentas inscritas.

## P2

### ARCH-005. El cierre y las alertas no ven a los estudiantes activos sin ficha

- **Categoría:** Corrección
- **Prioridad:** P2
- **Estado:** Comportamiento confirmado; la regla debe decidirla el negocio
- **Confianza:** Alta
- **Registro previo:** Nuevo
- **Archivos y líneas:** `app/src/modules/academic-periods/dao/prisma-academic-period.dao.ts:148-158`; `app/src/modules/notifications/dao/prisma-alert-sweep.dao.ts:47-49`
- **Problema y evidencia técnica:** Ambas consultas parten de las fichas existentes, así que un estudiante sin ficha no cuenta. La especificación solo exige que no haya fichas sin cerrar.
- **Causa raíz:** Se cuenta desde las fichas y no desde los estudiantes.
- **Impacto técnico:** Cierre con 0 pendientes.
- **Impacto en el negocio:** Estudiantes sin nota que se descubren al promover.
- **Módulos afectados:** academic-periods, notifications
- **Recomendación:** Informar cuántos estudiantes no tienen ficha y pedir confirmación explícita.
- **Alternativa más sencilla:** Un aviso en la respuesta. No bloquear siempre: una universidad sin modelo no podría cerrar.
- **Esfuerzo (horas, estimado):** 4-6
- **Riesgo del refactor:** Medio
- **Criterios de aceptación:** Cerrar con N estudiantes sin ficha informa N.
- **Pruebas necesarias:** Integración: una ficha faltante y una universidad sin modelo.
- **Beneficio esperado:** El problema se ve antes del cierre.
- **Métrica:** Ese conteo por periodo.

### ARCH-006. Suspender y reactivar deja una ficha cerrada sin revisión

- **Categoría:** Máquina de estados
- **Prioridad:** P2
- **Estado:** Confirmado por código
- **Confianza:** Alta
- **Registro previo:** Nuevo
- **Archivos y líneas:** `app/src/modules/academic-tracking/listeners/beneficiary-events.listener.ts:128-141,226-229`
- **Problema y evidencia técnica:** Suspender cierra cualquier ficha abierta. Reactivar solo reabre las que no tienen nota final, pero la nota final aparece al entregar todos los cortes, antes de la revisión.
- **Causa raíz:** CLOSED tiene dos significados y se distinguen por deducción.
- **Impacto técnico:** Cierre sin revisión ni control de inglés.
- **Impacto en el negocio:** Se puede saltar la revisión de Secretaría, por error o a propósito.
- **Módulos afectados:** academic-tracking, beneficiaries
- **Recomendación:** Marcar las fichas cerradas por cambio de estado y reabrir esas.
- **Alternativa más sencilla:** Al reactivar, devolver a corrección toda ficha cerrada mientras no estaba activo.
- **Esfuerzo (horas, estimado):** 4-8
- **Riesgo del refactor:** Bajo-medio
- **Criterios de aceptación:** Tras reactivar no queda CLOSED ninguna ficha sin aprobación.
- **Pruebas necesarias:** Integración desde OPEN con nota final y desde CLOSURE_REQUESTED.
- **Beneficio esperado:** La revisión deja de ser evitable.
- **Métrica:** Fichas CLOSED sin aprobación auditada.

### ARCH-009. Hay dos formas de escribir la auditoría, y la de usuarios puede perderse

- **Categoría:** Auditoría
- **Prioridad:** P2
- **Estado:** Confirmado
- **Confianza:** Alta
- **Registro previo:** F-IAM-008, F-DB-007, F-ARC-002, F-DB-006
- **Archivos y líneas:** `app/src/common/interceptors/audit.interceptor.ts:81-112`; `app/src/modules/users/users.service.ts:44,100,117,146`; `app/src/database/prisma-audit-logger.ts:16-36`
- **Problema y evidencia técnica:** Los cambios de rol, estado y universidad se auditan después de aplicarse; si falla el registro solo queda un log. La auditoría transaccional no guarda la IP.
- **Causa raíz:** Usuarios conservó el mecanismo antiguo.
- **Impacto técnico:** Un cambio puede quedar sin registro.
- **Impacto en el negocio:** Poca evidencia justo en las operaciones más sensibles.
- **Módulos afectados:** common, users, audit, programs, sessions
- **Recomendación:** Auditar dentro de la transacción de usuarios y añadir la IP. Comprobar antes si better-auth puede compartir esa transacción.
- **Alternativa más sencilla:** Mantener el interceptor, probarlo y avisar si falla.
- **Esfuerzo (horas, estimado):** 8-14
- **Riesgo del refactor:** Medio
- **Criterios de aceptación:** Si falla la auditoría, el cambio se revierte; una fila por acción, con IP.
- **Pruebas necesarias:** Auditor que falla a propósito.
- **Beneficio esperado:** Trazabilidad completa.
- **Métrica:** Cambios auditados fuera de transacción = 0.

### ARCH-010. Las rutas nativas `/api/auth/*` no pasan por los controles de Nest

- **Categoría:** Seguridad
- **Prioridad:** P2
- **Estado:** Confirmado estáticamente
- **Confianza:** Alta en el montaje, media en ejecución
- **Registro previo:** F-IAM-002, F-IAM-005, F-ARC-003
- **Archivos y líneas:** `app/src/modules/auth/setup/mount-better-auth.ts:34`; `app/src/modules/auth/config/better-auth.config.ts:92`
- **Problema y evidencia técnica:** La librería publica todo lo que no se desactiva. La regla de complejidad de contraseñas solo existe en la ruta propia.
- **Causa raíz:** Se añadió una fachada sin cerrar la puerta original.
- **Impacto técnico:** Contraseñas que no cumplen la política; cambio sin auditar.
- **Impacto en el negocio:** Cuentas más débiles de lo previsto.
- **Módulos afectados:** auth, password-recovery
- **Recomendación:** Lista de rutas permitidas en el montaje y regla de contraseña en un gancho de la librería.
- **Alternativa más sencilla:** Ampliar `disabledPaths`.
- **Esfuerzo (horas, estimado):** 4-8
- **Riesgo del refactor:** Medio: afecta al contrato con el frontend
- **Criterios de aceptación:** Una ruta fuera de la lista da 404; la contraseña débil se rechaza por ambas vías.
- **Pruebas necesarias:** E2E sobre la lista.
- **Beneficio esperado:** Una sola política real.
- **Métrica:** Rutas accesibles = rutas documentadas.

### ARCH-011. Tres filtros de alcance tratan a un estudiante como usuario global

- **Categoría:** Autorización
- **Prioridad:** P2
- **Estado:** Latente; hoy no es alcanzable
- **Confianza:** Alta
- **Registro previo:** Nuevo
- **Archivos y líneas:** `app/src/modules/audit/audit.service.ts:65`; `app/src/modules/risk/services/risk-overview.service.ts:84-85`; `app/src/modules/alert-actions/alert-actions.service.ts:52`
- **Problema y evidencia técnica:** Si no hay universidad en el alcance, no filtran. Hoy lo impide que STUDENT no tenga esos permisos.
- **Causa raíz:** «Sin universidad» significa dos cosas distintas.
- **Impacto técnico:** Un permiso nuevo abriría datos de todas.
- **Impacto en el negocio:** Posible exposición entre universidades tras un cambio inocente.
- **Módulos afectados:** audit, risk, alert-actions, auth
- **Recomendación:** Un método único con un caso por tipo de alcance, usado también en los tres filtros idénticos de listas.
- **Alternativa más sencilla:** Comprobar `scope.type === "GLOBAL"` en los tres (1-2 h).
- **Esfuerzo (horas, estimado):** 4-6
- **Riesgo del refactor:** Bajo
- **Criterios de aceptación:** Un alcance STUDENT se rechaza en los tres aunque tenga el permiso.
- **Pruebas necesarias:** Unitaria por tipo de alcance.
- **Beneficio esperado:** Un cambio de permisos no cambia el alcance de datos.
- **Métrica:** Filtros que fallan abiertos: de 3 a 0.

### ARCH-012. Los cambios de un plan de condonación leen el plan sin bloqueo

- **Categoría:** Concurrencia
- **Prioridad:** P2
- **Estado:** Confirmado; la carrera no se reprodujo
- **Confianza:** Alta
- **Registro previo:** F-CON-04, más amplio de lo anotado
- **Archivos y líneas:** `app/src/modules/condonation-plans/services/plan-access.service.ts:39-50`; `app/src/modules/condonation-plans/services/condonation-plans.service.ts:142-157`; `app/src/modules/condonation-plans/services/plan-workflow.service.ts:60-85`
- **Problema y evidencia técnica:** Comprobar el estado y escribir son pasos separados.
- **Causa raíz:** Falta bloquear la fila antes de leer.
- **Impacto técnico:** El plan puede diferir de su versión aprobada; horas añadidas tras el informe.
- **Impacto en el negocio:** Evidencia débil en una condonación de deuda.
- **Módulos afectados:** condonation-plans
- **Recomendación:** Un `withLockedPlan` para escrituras, tomando antes el bloqueo del beneficiario.
- **Alternativa más sencilla:** Condición de estado en la actualización.
- **Esfuerzo (horas, estimado):** 3-5
- **Riesgo del refactor:** Bajo-medio: orden de bloqueos
- **Criterios de aceptación:** Dos operaciones simultáneas dan un 409 y la versión coincide con el plan.
- **Pruebas necesarias:** Integración con dos conexiones.
- **Beneficio esperado:** El plan aprobado es el que consta.
- **Métrica:** Planes distintos de su última versión = 0.

### ARCH-013. Operaciones que crecen con los datos tienen límites fijos sin medir

- **Categoría:** Escalabilidad
- **Prioridad:** P2
- **Estado:** Potencial
- **Confianza:** Media
- **Registro previo:** Parcial en F-TRK-020
- **Archivos y líneas:** `app/src/database/prisma-transaction-runner.ts:15-17`; `app/src/database/database-pool.ts:20`; `app/src/modules/risk/services/risk-policy.service.ts:40-59`
- **Problema y evidencia técnica:** Cerrar periodo, cambiar la política de riesgo, asignar un modelo o generar un reporte nacional corren con 5 s por transacción o 15 s por consulta.
- **Causa raíz:** Límites por defecto nunca probados con volumen.
- **Impacto técnico:** Fallo que ningún reintento resuelve.
- **Impacto en el negocio:** No poder cerrar un periodo o sacar un reporte grande.
- **Módulos afectados:** academic-periods, risk, grading-models, promotions, reports
- **Recomendación:** Medir con 4000 estudiantes por universidad y ajustar solo el flujo que lo necesite.
- **Alternativa más sencilla:** No cambiar nada si quedan por debajo de la mitad del límite.
- **Esfuerzo (horas, estimado):** 4-8
- **Riesgo del refactor:** Bajo
- **Criterios de aceptación:** Cada flujo termina en menos de la mitad de su límite.
- **Pruebas necesarias:** Guion de volumen.
- **Beneficio esperado:** Capacidad conocida antes de producción.
- **Métrica:** Duración por flujo.

### ARCH-014. El correo comparte sitio con el cálculo de riesgo y los avisos perdidos no se reintentan

- **Categoría:** Resiliencia
- **Prioridad:** P2
- **Estado:** Estructura confirmada; impacto potencial
- **Confianza:** Alta / media
- **Registro previo:** F-MON-005
- **Archivos y líneas:** `app/src/config/background-jobs.ts:25-28`; `app/src/modules/notifications/alert-notice.service.ts:30-68`
- **Problema y evidencia técnica:** Los correos se envían de uno en uno dentro de una de las dos plazas de trabajo.
- **Causa raíz:** Envío secuencial en una tarea compartida.
- **Impacto técnico:** Un SMTP que no responde retiene la plaza.
- **Impacto en el negocio:** Riesgo desactualizado y avisos que no llegan.
- **Módulos afectados:** notifications, mail, risk
- **Recomendación:** Parar tras varios fallos seguidos, sin marcar el resto como enviados.
- **Alternativa más sencilla:** Cola de correo separada.
- **Esfuerzo (horas, estimado):** 2-4
- **Riesgo del refactor:** Bajo
- **Criterios de aceptación:** El riesgo sigue calculándose con un SMTP mudo.
- **Pruebas necesarias:** Servidor de prueba que no contesta.
- **Beneficio esperado:** Un proveedor externo no frena el resto.
- **Métrica:** Antigüedad de la tarea de riesgo más vieja.

### ARCH-016. Reanudar una importación de beneficiarios no tiene pruebas

- **Categoría:** Testing
- **Prioridad:** P2
- **Estado:** Confirmado; no se halló un defecto grave
- **Confianza:** Alta
- **Registro previo:** Nuevo
- **Archivos y líneas:** `app/src/modules/beneficiaries/services/import-idempotency.service.ts:33-81`
- **Problema y evidencia técnica:** Ninguna prueba envía `Idempotency-Key`; el servicio tiene 5,6 % de ramas cubiertas. Si se corta entre registrar una fila y anotarla, el reintento la informa como ya registrada.
- **Causa raíz:** Solo se probó el DAO.
- **Impacto técnico:** Regresión invisible.
- **Impacto en el negocio:** Informe de importación equivocado.
- **Módulos afectados:** beneficiaries
- **Recomendación:** Pruebas de repetición, archivo distinto, en curso, toma de control y reanudación.
- **Alternativa más sencilla:** Solo repetición y reanudación.
- **Esfuerzo (horas, estimado):** 3-5
- **Riesgo del refactor:** Ninguno
- **Criterios de aceptación:** Se recorren todas las ramas.
- **Pruebas necesarias:** Unitarias y una e2e.
- **Beneficio esperado:** Confianza en cargas masivas.
- **Métrica:** Ramas: de 5,6 % a 85 %.

### ARCH-017. Promociones tiene pruebas unitarias débiles y ninguna prueba va de HTTP a PostgreSQL

- **Categoría:** Testing
- **Prioridad:** P2
- **Estado:** Confirmado
- **Confianza:** Alta
- **Registro previo:** Nuevo
- **Archivos y líneas:** `app/src/modules/promotions/services/promotions.service.spec.ts:333-337`; `app/test/helpers/test-api.ts:54-104`
- **Problema y evidencia técnica:** Tres aserciones comparan un valor consigo mismo. Las e2e sustituyen DAO, transacciones y auditoría. La integración sí cubre promover, graduar y un lote grande.
- **Causa raíz:** Las capas se prueban por separado.
- **Impacto técnico:** El montaje completo nunca se ejerce.
- **Impacto en el negocio:** El módulo que decide quién avanza es de los menos cubiertos.
- **Módulos afectados:** promotions, todos
- **Recomendación:** Quitar esas aserciones, comprobar argumentos y añadir pruebas con NestJS, PostgreSQL y Redis reales en un entorno aislado, en este orden: apertura y fichas, cierre, promoción, importación, condonación, auditoría y aislamiento entre universidades. No hay que duplicar las 227 e2e.
- **Alternativa más sencilla:** Solo las aserciones (1 h).
- **Esfuerzo (horas, estimado):** 17-25
- **Riesgo del refactor:** Ninguno
- **Criterios de aceptación:** Los siete flujos críticos cruzan todas las capas; los cuatro primeros, antes que el resto.
- **Pruebas necesarias:** La propia prueba.
- **Beneficio esperado:** Detecta errores de montaje.
- **Métrica:** Ramas de promociones: de 49 % a 70 %.

### ARCH-018. Reabrir un periodo no avisa de las promociones ya ejecutadas

- **Categoría:** Flujo de negocio
- **Prioridad:** P2
- **Estado:** Confirmado
- **Confianza:** Alta
- **Registro previo:** Parcial en F-INS-11
- **Archivos y líneas:** `app/src/modules/academic-periods/services/period-lifecycle.service.ts:106-132`
- **Problema y evidencia técnica:** Una nota corregida de aprobado a reprobado conserva la promoción, y no hay ruta para deshacerla.
- **Causa raíz:** Los dos flujos no se relacionan.
- **Impacto técnico:** Promoción más antigua que su ficha.
- **Impacto en el negocio:** Un estudiante avanza con una nota ya corregida.
- **Módulos afectados:** academic-periods, promotions
- **Recomendación:** Mostrar cuántas promociones hay y pedir confirmación.
- **Alternativa más sencilla:** Solo el aviso. No deshacer automáticamente.
- **Esfuerzo (horas, estimado):** 3-6
- **Riesgo del refactor:** Bajo
- **Criterios de aceptación:** Reabrir con N promociones muestra N.
- **Pruebas necesarias:** Integración.
- **Beneficio esperado:** Decisión informada.
- **Métrica:** Promociones anteriores al último cierre de su ficha.

### ARCH-019. El tipo `Transaction` es `unknown`

- **Categoría:** Mantenibilidad
- **Prioridad:** P2
- **Estado:** Confirmado; sin mal uso actual
- **Confianza:** Alta
- **Registro previo:** Conocido
- **Archivos y líneas:** `app/src/common/ports/transaction-runner.ts:2`; `app/src/database/transaction-client.ts:6-11`
- **Problema y evidencia técnica:** Transacciones públicas, de universidad y de better-auth comparten un tipo opaco, con unas 45 conversiones manuales.
- **Causa raíz:** Se ocultó Prisma sin distinguir los casos.
- **Impacto técnico:** Usar la equivocada solo falla al ejecutar.
- **Impacto en el negocio:** El aislamiento depende del cuidado de quien programa.
- **Módulos afectados:** database, todos los DAO
- **Recomendación:** Dos tipos con marca, pública y de universidad; conversiones solo en `database/`.
- **Alternativa más sencilla:** Marcar solo la de universidad.
- **Esfuerzo (horas, estimado):** 8-12
- **Riesgo del refactor:** Bajo: solo tipos
- **Criterios de aceptación:** Pasar la transacción equivocada no compila.
- **Pruebas necesarias:** Comprobación de tipos.
- **Beneficio esperado:** El compilador vigila el aislamiento.
- **Métrica:** Conversiones: de 45 a unas 4.

### ARCH-020. Las pruebas de arquitectura no cubren rutas ni dos direcciones

- **Categoría:** Fitness functions
- **Prioridad:** P2
- **Estado:** Confirmado
- **Confianza:** Alta
- **Registro previo:** Nuevo
- **Archivos y líneas:** `app/test/architecture/dependency-rules.spec.ts:29-35`; `app/test/architecture/module-boundaries.spec.ts:26-29`
- **Problema y evidencia técnica:** No se vigila que `database` no importe módulos, los DAO ajenos en el worker, la escritura en tablas ajenas ni el alcance de cada ruta.
- **Causa raíz:** Reglas añadidas caso a caso.
- **Impacto técnico:** Una ruta sin alcance pasa inadvertida.
- **Impacto en el negocio:** Exposición por olvido.
- **Módulos afectados:** test, auth
- **Recomendación:** Añadir esas reglas en Vitest y una tabla de rutas con permiso y alcance.
- **Alternativa más sencilla:** Las reglas de importación y la lista de rutas públicas (2-3 h).
- **Esfuerzo (horas, estimado):** 8-10
- **Riesgo del refactor:** Ninguno
- **Criterios de aceptación:** Cada regla falla ante una infracción provocada.
- **Pruebas necesarias:** Las propias reglas.
- **Beneficio esperado:** La arquitectura no se degrada en silencio.
- **Métrica:** Rutas en la tabla = rutas en el código (139).

### ARCH-021. Operaciones, especificaciones comunes y registros de hallazgos contienen datos falsos

- **Categoría:** Documentación
- **Prioridad:** P2
- **Estado:** Confirmado en la muestra revisada
- **Confianza:** Alta
- **Registro previo:** F-DOC-001 y otros
- **Archivos y líneas:** `docs/operations/deployment.md:39,42`; `specs/api.md:140,150`; `docs/audits/technical-debt/technical-debt.md:12,14`
- **Problema y evidencia técnica:** La guía describe una restauración que el script no hace; la especificación da un plazo que el código rechaza; hay problemas ya resueltos que figuran abiertos.
- **Causa raíz:** Varios documentos repiten el mismo dato sin dueño.
- **Impacto técnico:** Alguien puede «corregir» código correcto.
- **Impacto en el negocio:** Incidentes más largos y prioridades equivocadas.
- **Módulos afectados:** docs, specs
- **Recomendación:** Corregir primero operaciones, cerrar lo resuelto y marcar como no mantenidas las especificaciones antiguas.
- **Alternativa más sencilla:** Solo eso.
- **Esfuerzo (horas, estimado):** 8-14
- **Riesgo del refactor:** Ninguno
- **Criterios de aceptación:** Cada línea corregida coincide con el código.
- **Pruebas necesarias:** El ensayo de restauración sigue el texto.
- **Beneficio esperado:** Documentación fiable para personas y para IA.
- **Métrica:** Entradas obsoletas en una muestra de 20.

### ARCH-022. Tres intentos fallidos bloquean una cuenta desde cualquier lugar

- **Categoría:** Seguridad
- **Prioridad:** P2
- **Estado:** Confirmado; riesgo aceptado
- **Confianza:** Alta
- **Registro previo:** F-009 (22-12-2026)
- **Archivos y líneas:** `app/src/modules/auth/config/login-throttle.ts:43`; `app/src/config/rate-limits.ts:8`
- **Problema y evidencia técnica:** El límite va solo por correo.
- **Causa raíz:** Clave por correo sin IP.
- **Impacto técnico:** Bloqueo de 15 min.
- **Impacto en el negocio:** Un ADMIN bloqueado durante un cierre.
- **Módulos afectados:** auth
- **Recomendación:** Límite estricto por correo e IP, y otro más alto por correo.
- **Alternativa más sencilla:** Subir la variable (0,5 h).
- **Esfuerzo (horas, estimado):** 4
- **Riesgo del refactor:** Bajo
- **Criterios de aceptación:** Los fallos desde A no bloquean a B.
- **Pruebas necesarias:** Dos IP.
- **Beneficio esperado:** Menos bloqueos provocados.
- **Métrica:** Bloqueos por día.

### ARCH-024. Los filtros de PDF y DOCX se pueden evitar, y no hay cuota ni antivirus

- **Categoría:** Archivos
- **Prioridad:** P2
- **Estado:** Confirmado por lectura; no se intentó
- **Confianza:** Media-alta
- **Registro previo:** F-CON-01, F-CON-02, F-CON-08, F-CON-14
- **Archivos y líneas:** `app/src/modules/evidences/rules/pdf-content.ts:45,103`; `app/src/modules/evidences/rules/office-content.ts:37-39`
- **Problema y evidencia técnica:** Buscan patrones de texto. Los archivos se sirven como descarga, lo que limita el daño.
- **Causa raíz:** Filtrado por patrones.
- **Impacto técnico:** Contenido activo podría pasar.
- **Impacto en el negocio:** Riesgo para el equipo de quien revisa.
- **Módulos afectados:** evidences, storage
- **Recomendación:** Cuota por estudiante y, después, antivirus.
- **Alternativa más sencilla:** Avisar del límite en la guía de revisión.
- **Esfuerzo (horas, estimado):** 4 (cuota) o 16-24 (antivirus)
- **Riesgo del refactor:** Bajo
- **Criterios de aceptación:** Superar la cuota da error 4xx.
- **Pruebas necesarias:** Subida por encima de la cuota.
- **Beneficio esperado:** Disco y revisores protegidos.
- **Métrica:** Bytes por estudiante.

### ARCH-027. Carrera al cerrar un periodo y orden de bloqueos inverso

- **Categoría:** Concurrencia
- **Prioridad:** P2
- **Estado:** Corregido en la rama `prod/closure`
- **Confianza:** Media-alta
- **Registro previo:** F-DB-003
- **Archivos y líneas:** `app/prisma/migrations/20261215000000_grading_rules/migration.sql:172-185`; `app/src/modules/risk/dao/prisma-risk.dao.ts:224-234`
- **Problema y evidencia técnica:** Una ficha puede salir de CLOSED mientras se cierra el periodo; un autorreporte y el cierre pueden esperarse mutuamente.
- **Causa raíz:** El periodo no se bloquea primero en todos los flujos.
- **Impacto técnico:** Una transición tardía o un error 500.
- **Impacto en el negocio:** Mínimo.
- **Módulos afectados:** academic-tracking, self-reports, risk
- **Recomendación:** Bloquear el periodo primero, como ya hace bienestar.
- **Alternativa más sencilla:** Aceptarlo.
- **Esfuerzo (horas, estimado):** 4-6
- **Riesgo del refactor:** Medio
- **Criterios de aceptación:** Con dos conexiones, una recibe 409.
- **Pruebas necesarias:** Integración.
- **Beneficio esperado:** Consistencia al cerrar.
- **Métrica:** Errores 40P01.

## P3

### ARCH-025. Varios módulos escriben tablas de otros

- **Categoría:** Acoplamiento
- **Prioridad:** P3
- **Estado:** Confirmado; sin dato erróneo
- **Confianza:** Alta
- **Registro previo:** Amplía F-ARC-007
- **Archivos y líneas:** `app/src/modules/condonation-plans/dao/closure.dao.ts:54,102`; `app/src/modules/grading-models/dao/prisma-grading-model-assignment.dao.ts:71`; `app/src/modules/promotions/dao/improvement.dao.ts:15-33`
- **Problema y evidencia técnica:** La propiedad de las tablas no está declarada.
- **Causa raíz:** Sin mapa de dueños.
- **Impacto técnico:** Una regla futura puede olvidarse en un sitio.
- **Impacto en el negocio:** Ninguno hoy.
- **Módulos afectados:** condonation-plans, grading-models, promotions
- **Recomendación:** Lista de escrituras ajenas con prueba que impida nuevas.
- **Alternativa más sencilla:** Comentario que nombre al dueño.
- **Esfuerzo (horas, estimado):** 0-6
- **Riesgo del refactor:** Bajo
- **Criterios de aceptación:** Una escritura ajena nueva hace fallar la prueba.
- **Pruebas necesarias:** La regla.
- **Beneficio esperado:** Acoplamiento visible.
- **Métrica:** Entradas de la lista.

### ARCH-026. Se pide una segunda conexión dentro de una transacción

- **Categoría:** Capacidad
- **Prioridad:** P3
- **Estado:** Corregido en la rama `prod/closure` para beneficiarios, fichas y promociones
- **Confianza:** Alta
- **Registro previo:** Amplía F-BEN-012
- **Archivos y líneas:** `app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts:115,328`; `app/src/modules/academic-tracking/services/tracking-records.service.ts:97-117`
- **Problema y evidencia técnica:** Promover lee datos comunes por otra conexión.
- **Causa raíz:** Datos compartidos resueltos por estudiante.
- **Impacto técnico:** Esperas de hasta 5 s con concurrencia.
- **Impacto en el negocio:** Errores 500 temporales.
- **Módulos afectados:** promotions, beneficiaries, academic-tracking
- **Recomendación:** Resolver esos datos antes de la transacción.
- **Alternativa más sencilla:** Medir antes.
- **Esfuerzo (horas, estimado):** 6-10
- **Riesgo del refactor:** Medio
- **Criterios de aceptación:** Promover funciona con una sola conexión.
- **Pruebas necesarias:** Integración con DB_POOL_MAX=1.
- **Beneficio esperado:** Más capacidad.
- **Métrica:** Esperas de conexión.

### ARCH-028. Detalles del montaje de módulos

- **Categoría:** Módulos
- **Prioridad:** P3
- **Estado:** Confirmado
- **Confianza:** Alta
- **Registro previo:** F-ARC-006, F-ARC-009
- **Archivos y líneas:** `app/src/modules/ies/ies.service.ts:38-40`; `app/src/modules/notifications/alert-sweep.module.ts:21-22`; `app/src/modules/promotions/promotions.module.ts:65-69`
- **Problema y evidencia técnica:** Sustituto silencioso en `ies`, servicio ajeno montado a mano, exportaciones sin uso y diez entradas directas a `auth`.
- **Causa raíz:** Contratos sin declarar.
- **Impacto técnico:** Un fallo de montaje no se vería al arrancar.
- **Impacto en el negocio:** Bajo: falla bloqueando.
- **Módulos afectados:** ies, notifications, promotions, auth
- **Recomendación:** Quitar `@Optional`, probar el montaje del worker y recortar exportaciones.
- **Alternativa más sencilla:** Al tocar cada módulo.
- **Esfuerzo (horas, estimado):** 4-8
- **Riesgo del refactor:** Bajo
- **Criterios de aceptación:** Sin el proveedor, la aplicación no arranca.
- **Pruebas necesarias:** Compilación del módulo.
- **Beneficio esperado:** Errores al arrancar, no en uso.
- **Métrica:** Excepciones en las pruebas de arquitectura.

### ARCH-029. El mismo ADMIN puede solicitar y aprobar

- **Categoría:** Control interno
- **Prioridad:** P3
- **Estado:** Confirmado; puede ser intencional
- **Confianza:** Alta
- **Registro previo:** F-GRP-008, F-CON-12
- **Archivos y líneas:** `app/src/modules/promotions/rules/promotion-evaluator.rules.ts:379-404`; `app/src/modules/evidences/evidences.service.ts:138-173`
- **Problema y evidencia técnica:** No se compara quién solicita con quién aprueba.
- **Causa raíz:** Regla no definida.
- **Impacto técnico:** Ninguno.
- **Impacto en el negocio:** Falta de doble control.
- **Módulos afectados:** promotions, evidences
- **Recomendación:** Rechazarlo, si el negocio lo pide.
- **Alternativa más sencilla:** Marcarlo en la auditoría.
- **Esfuerzo (horas, estimado):** 3-4
- **Riesgo del refactor:** Bajo
- **Criterios de aceptación:** Aprobarse a sí mismo da 409.
- **Pruebas necesarias:** Unitaria.
- **Beneficio esperado:** Doble control.
- **Métrica:** Autoaprobaciones.

### ARCH-030. Parada y reinicio de procesos

- **Categoría:** Despliegue
- **Prioridad:** P3
- **Estado:** Confirmado; impacto pequeño
- **Confianza:** Media-alta
- **Registro previo:** Nuevo
- **Archivos y líneas:** `app/src/worker/processors/background-worker.service.ts:87`; `deploy/compose/docker-compose.prod.yml:131`; `app/src/config/report-exports.ts:8`
- **Problema y evidencia técnica:** Sin Redis el worker tarda 1 min en cerrarse; la API solo tiene 10 s; un reporte interrumpido espera hasta 15 min.
- **Causa raíz:** Se espera a una conexión que reintenta sin fin.
- **Impacto técnico:** Cierre forzado; no se pierde trabajo.
- **Impacto en el negocio:** Una promoción larga puede cortarse al desplegar; se puede reanudar.
- **Módulos afectados:** worker, deploy, reports
- **Recomendación:** Dar 30-60 s a la API para cerrar.
- **Alternativa más sencilla:** Aceptar el resto.
- **Esfuerzo (horas, estimado):** 1-3
- **Riesgo del refactor:** Bajo
- **Criterios de aceptación:** Una petición de 30 s sobrevive a la parada.
- **Pruebas necesarias:** Manual.
- **Beneficio esperado:** Despliegues limpios.
- **Métrica:** Tiempo de parada.

### ARCH-031. Buscar por id recorre todas las universidades

- **Categoría:** Escalabilidad
- **Prioridad:** P3
- **Estado:** Confirmado; costo sin medir
- **Confianza:** Media
- **Registro previo:** Parcialmente nuevo
- **Archivos y líneas:** `app/src/modules/academic-tracking/dao/prisma-tracking-record.dao.ts:324-329`; `app/src/modules/promotions/dao/prisma-promotion.dao.ts:107,127`
- **Problema y evidencia técnica:** Una consulta de índice por universidad en cada petición.
- **Causa raíz:** El id no dice a qué universidad pertenece.
- **Impacto técnico:** Crece con cada universidad.
- **Impacto en el negocio:** Ninguno con decenas.
- **Módulos afectados:** academic-tracking, promotions, risk, self-reports
- **Recomendación:** Añadir `ies_id` a dos uniones.
- **Alternativa más sencilla:** Esperar una medición.
- **Esfuerzo (horas, estimado):** 1-2
- **Riesgo del refactor:** Bajo
- **Criterios de aceptación:** Mismo resultado leyendo un solo esquema.
- **Pruebas necesarias:** Plan de ejecución.
- **Beneficio esperado:** Costo estable.
- **Métrica:** p95 por número de universidades.

### ARCH-032. Herramientas de prueba con huecos

- **Categoría:** Testing
- **Prioridad:** P3
- **Estado:** Confirmado
- **Confianza:** Alta
- **Registro previo:** Parcial en F-PLT-006
- **Archivos y líneas:** `app/test/fakes/beneficiary-fakes.ts:57-73,211-225`; `app/.oxlintrc.json`
- **Problema y evidencia técnica:** Dobles en memoria que ordenan o filtran distinto, `as never`, avisos que no fallan y sin detección de cambios incompatibles de API.
- **Causa raíz:** Nada compara los dobles con Prisma.
- **Impacto técnico:** Confianza falsa en algunas e2e.
- **Impacto en el negocio:** Indirecto.
- **Módulos afectados:** test
- **Recomendación:** Corregir las diferencias conocidas y usar `--deny-warnings`.
- **Alternativa más sencilla:** Al tocar cada prueba.
- **Esfuerzo (horas, estimado):** 3-6
- **Riesgo del refactor:** Ninguno
- **Criterios de aceptación:** 0 diferencias conocidas.
- **Pruebas necesarias:** Las existentes.
- **Beneficio esperado:** Pruebas más fiables.
- **Métrica:** Diferencias conocidas.

### ARCH-033. Detalles menores de seguridad y configuración

- **Categoría:** Seguridad
- **Prioridad:** P3
- **Estado:** Confirmado
- **Confianza:** Alta
- **Registro previo:** F-SEC-02, F-SEC-04, F-SEC-05, F-SEC-06, F-SEC-07
- **Archivos y líneas:** `app/src/config/env.schema.ts:31-40`; `app/src/main.ts:23`
- **Problema y evidencia técnica:** Variables de producción opcionales, falta `no-store` y no se avisa al correo antiguo cuando cambia.
- **Causa raíz:** Valores por defecto permisivos.
- **Impacto técnico:** Mitigado por el Compose entregado.
- **Impacto en el negocio:** Bajo.
- **Módulos afectados:** config, beneficiaries
- **Recomendación:** `no-store` global y variables obligatorias en producción.
- **Alternativa más sencilla:** Nada si solo se despliega con Compose.
- **Esfuerzo (horas, estimado):** 3-6
- **Riesgo del refactor:** Bajo
- **Criterios de aceptación:** Sin la variable no arranca.
- **Pruebas necesarias:** Pruebas de `env.schema`.
- **Beneficio esperado:** Menos errores de configuración.
- **Métrica:** Arranques inválidos detectados.

### ARCH-034. Eventos sin suscriptor y ficha abierta al graduar

- **Categoría:** Simplicidad
- **Prioridad:** P3
- **Estado:** Confirmado
- **Confianza:** Alta
- **Registro previo:** F-ARC-008
- **Archivos y líneas:** `app/src/modules/academic-tracking/services/tracking-events.service.ts:29,50`; `app/src/modules/promotions/services/student-promotion.service.ts:186`
- **Problema y evidencia técnica:** Cinco de diez eventos no los escucha nadie; graduar puede dejar abierta la ficha siguiente.
- **Causa raíz:** Anticipación de necesidades.
- **Impacto técnico:** Código sin uso.
- **Impacto en el negocio:** Ninguno.
- **Módulos afectados:** academic-tracking, grading-models, self-reports, wellbeing
- **Recomendación:** Usar `grading-model.assigned` para ARCH-003 y borrar los demás.
- **Alternativa más sencilla:** Marcarlos como reservados.
- **Esfuerzo (horas, estimado):** 2-4
- **Riesgo del refactor:** Bajo
- **Criterios de aceptación:** Cada evento tiene suscriptor o motivo.
- **Pruebas necesarias:** Las existentes.
- **Beneficio esperado:** Menos código.
- **Métrica:** Eventos sin suscriptor.

### ARCH-035. Mantenimiento de la documentación

- **Categoría:** Documentación
- **Prioridad:** P3
- **Estado:** Confirmado
- **Confianza:** Alta
- **Registro previo:** F-PLT-024, F-DOC-015
- **Archivos y líneas:** `docs/development/setup.md:109-121`; `app/src/modules/wellbeing/wellbeing.controller.ts:137`
- **Problema y evidencia técnica:** La guía sin Docker no arranca el worker; un texto de bienestar omite que el registro es por ciclo; 471 enlaces a líneas y 47 changelogs sin publicar.
- **Causa raíz:** Reglas de documentación costosas.
- **Impacto técnico:** Horas perdidas al incorporarse.
- **Impacto en el negocio:** Bajo.
- **Módulos afectados:** docs, wellbeing
- **Recomendación:** Corregir los dos primeros ahora.
- **Alternativa más sencilla:** El resto al editar.
- **Esfuerzo (horas, estimado):** 3-4
- **Riesgo del refactor:** Ninguno
- **Criterios de aceptación:** Una persona nueva ve «Background jobs started».
- **Pruebas necesarias:** Seguir la guía desde cero.
- **Beneficio esperado:** Incorporación más rápida.
- **Métrica:** Minutos hasta arrancar.
