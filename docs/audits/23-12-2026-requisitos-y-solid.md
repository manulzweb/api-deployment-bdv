# Requisitos, estructura y SOLID

Fecha: 23/12/2026. Rama `fix/production-blockers`, commit `6d6d507`. Solo lectura: no se cambió código.

## Resultado

- **Requisitos:** el MVP (§14.2 del diseño funcional) está construido, pero dos comportamientos de la promoción no son aptos para producción: R-01 y R-02.
- **Estructura:** cumple. Las capas están separadas y CI lo comprueba con `check:structure`.
- **SOLID:** cumple en general. La excepción es responsabilidad única en `promotions`, y el fallo R-01 está en esa misma función.

## Método y límites

- Se contrastó el diseño funcional (§3 a §13) y `specs/requirements.md` con el código y con las decisiones de `specs/decisions/spec-discrepancies.md`. Lo acordado allí no se cuenta como fallo.
- Las medidas salen del árbol de sintaxis de 575 archivos de `app/src` (47.129 líneas, sin pruebas ni código generado).
- R-01 se midió contra PostgreSQL 16 en un contenedor local. En otro servidor los números cambian.
- No se revisó el frontend. No es una lectura línea por línea de todo el código, así que puede haber fallos no listados.

## 1. Fallos de requisitos

### R-01. La promoción masiva falla con unos 300 estudiantes por IES (alta, confirmado)

> Corregido el 24/12/2026: se procesa en grupos, una transacción por grupo. Con 2.000 estudiantes terminó sin fallos en cerca de un minuto.

`PromotionExecutionService.execute` procesa todos los estudiantes de una IES en una transacción, con varias consultas por cada uno. `PrismaTenantTransactionRunner` no fija límite y rige el de Prisma: 5 segundos.

| Estudiantes | Abrir periodo (fichas) | Evaluar | Ejecutar promoción  |
| ----------- | ---------------------- | ------- | ------------------- |
| 200         | 0,4 s                  | 0,7 s   | 3,8 s, correcto     |
| 300         | 0,4 s                  | 0,9 s   | **falla a los 5 s** |
| 600         | 0,7 s                  | 1,8 s   | **falla a los 5 s** |
| 900         | 1,0 s                  | 2,6 s   | **falla a los 5 s** |

- Al fallar se revierte la IES completa: no quedan promociones a medias, pero nadie avanza.
- La evaluación automática al cerrar el periodo tiene el mismo problema con más volumen: con 2.000 estudiantes falló, guardó 0 evaluaciones y solo dejó un error en el log.
- **Mientras se corrige:** enviar `beneficiaryIds` en grupos pequeños, por ejemplo de 100. El máximo que admite la API, 200, quedó cerca del límite.
- **Solución:** procesar en lotes con una transacción por lote. Subir solo el tiempo límite mantiene los bloqueos más tiempo.

### R-02. Cerrar el periodo con fichas pendientes deja a los estudiantes como no promovidos (alta, confirmado)

> Corregido el 24/12/2026: el cierre responde `409` con la cantidad pendiente, y la ejecución deja fuera a quien no tenga la ficha cerrada.

F5 pide cerrar primero las fichas y después el periodo. `PeriodLifecycleService.close` y `PeriodIesService.approveClosure` no comprueban las fichas pendientes. Una ficha sin cerrar se evalúa como `NOT_ELIGIBLE` y la ejecución masiva la registra `NOT_PROMOTED`, con alerta y plan de mejora. En la medición, 200 estudiantes con notas pendientes quedaron así.

Hay una sola promoción por estudiante y periodo, y no existe una operación para deshacerla. Si el cierre fue por IES, tampoco se puede reabrir (#93).

**Solución:** rechazar el cierre con `409` e indicar cuántas fichas faltan, o exigir una confirmación expresa. Al ejecutar, dejar fuera a quien no tenga la ficha cerrada.

### R-03. El plan de mejora no se puede completar (media, confirmado)

F6.5 abre un plan de mejora para quien no es promovido. Se crea una tarea en `tasks`, pero la API solo la lee (`GET /promotions/{id}/improvement-plan`): ninguna ruta la edita ni la cierra. Además se abre una alerta `NOT_PROMOTED` y el motor de riesgo abre otra por el mismo motivo.

**Solución:** usar las acciones de alerta (`/alerts/{id}/actions`), que ya tienen responsable, fecha y cierre, y dejar una sola alerta.

### R-04. La bitácora de usuarios puede perderse (media, confirmado)

§12 pide que todo cambio sensible quede en bitácora y `ai/AGENTS.md` §7, que sea en la misma transacción. Crear, editar y desactivar usuarios usa `@Auditable`, que escribe después del cambio y, si falla, solo deja un log. Son las tres únicas rutas que lo usan.

### R-05. Rechazar un plan no avisa a nadie (media, confirmado)

§12 incluye los rechazos entre las notificaciones. `condonation-plans` no envía correo ni publica eventos: el operador se entera al entrar.

### R-06. Los eventos de periodo se pierden si la API se reinicia (media, confirmado en el código)

Las fichas al abrir y las evaluaciones al cerrar dependen de un evento en memoria, sin reintento. Las evaluaciones se pueden repetir con `POST /promotion-evaluations`; las fichas, solo una por una.

## 2. Cumplimiento por área

| Área                      | Estado  | Falta                                                                                         |
| ------------------------- | ------- | --------------------------------------------------------------------------------------------- |
| IES y programas (F1)      | Cumple  | El simulador es de la fase 2                                                                  |
| Modelos de calificación   | Cumple  | M5 a M7 son de la fase 2. Con notas ya cargadas, `KEEP` y `REQUEST_REVIEW` hacen lo mismo     |
| Periodos (F2)             | Parcial | R-02, R-06 y reabrir una IES cerrada (#93)                                                    |
| Estudiantes (F3)          | Cumple  | —                                                                                             |
| Ficha de seguimiento (F4) | Cumple  | —                                                                                             |
| Promoción (F6)            | Parcial | R-01, R-02 y R-03. Fuera del MVP: marca de «repitente» y promedio general de la carrera       |
| Bienestar (F7)            | Cumple  | —                                                                                             |
| Entrevistas (F7)          | No está | Fase 2 en el diseño; #95                                                                      |
| Autorreportes (F8)        | Parcial | Puntajes oficiales (#53) y comparación con la ventana anterior (#46)                          |
| Plan de condonación (F9)  | Parcial | R-05, editar el catálogo (#96) y escalar tras varios rechazos: se cuentan, pero no hay límite |
| Evidencias (F10)          | Cumple  | Excel se excluyó por decisión 38. No hay evidencia obligatoria por modalidad                  |
| Riesgo y alertas (F11)    | Parcial | Documentar una acción no cierra la alerta; se cierra a mano. Umbrales oficiales sin definir   |
| Reportes (F12)            | Parcial | Están los 4 del MVP; el resto en #97                                                          |
| Dashboard (§9.1)          | Parcial | Inglés, promociones, edad y sexo, autorreportes, entrevistas y cortes pendientes (#57)        |
| Roles y permisos (§11)    | Cumple  | —                                                                                             |
| Protección de datos (§12) | No está | Consentimiento y plazo de conservación: los define el área jurídica                           |

Criterios de aceptación del MVP (§14.4): están construidos. Quedan condicionados el de promover estudiantes (R-01 y R-02) y el de autorreportes, que necesita los puntajes.

## 3. Estructura

| Comprobación                                             | Resultado                                                          |
| -------------------------------------------------------- | ------------------------------------------------------------------ |
| Controladores que usan DAO, Prisma o la base             | 0                                                                  |
| `common/` que importa de `modules/`                      | 0                                                                  |
| Servicios que usan una implementación concreta de un DAO | 0                                                                  |
| `any`, aserciones `!`, `TODO`, pruebas saltadas          | 0                                                                  |
| Código duplicado (bloques de 10 líneas)                  | 1,5 %, casi todo Swagger                                           |
| Ciclos entre módulos                                     | `ies` ↔ `grading-models`, directo y a través de `academic-periods` |

- **E-01 (baja).** `beneficiaries`, `condonation-plans`, `evidences`, `self-reports` y `users` mezclan servicios y controladores en la raíz con carpetas propias.
- **E-02 (baja).** `specs/requirements.md` está desactualizado: da por pendientes autorreportes, condonación, riesgo y las fichas al abrir periodo, que ya existen.

## 4. SOLID y demás principios

> Esta sección describe el commit `6d6d507`. Después se dividieron promociones, beneficiarios, seguimiento y dashboard; R-01 y R-02 se corrigieron el 24/12/2026; R-03 a R-06 siguen abiertos.

| Principio                        | Estado               | Evidencia                                                                                                                                                   |
| -------------------------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **S**, responsabilidad única     | Cumple con excepción | `PromotionExecutionService.execute`: 280 líneas y complejidad 35. `runEvaluationForIesList`: 162 y 26. `BeneficiariesService`: 783 líneas y 10 dependencias |
| **O**, abierto a extensión       | Cumple               | Reglas de promoción y riesgo, modelos y formularios son datos. Un reporte nuevo sí exige tocar la consulta y las columnas                                   |
| **L**, sustitución               | Cumple               | Los DAO en memoria y los de Prisma se intercambian en las pruebas. No se encontraron implementaciones que rompan el contrato                                |
| **I**, interfaces pequeñas       | Parcial              | Puertos de `common` pequeños; `PromotionDao` tiene 18 métodos, `TrackingRecordDao` 16 y `ReportExportDao` 13                                                |
| **D**, depender de abstracciones | Cumple               | DAO y puertos abstractos. Detalle: 7 servicios importan enums generados por Prisma                                                                          |
| DRY                              | Cumple               | 1,5 % de duplicación                                                                                                                                        |
| Funciones cortas                 | Parcial              | 132 de 2.439 pasan de 30 líneas (parte es configuración declarativa) y 41 de 50; 34 superan complejidad 10                                                  |
| Máximo 4 parámetros              | Parcial              | 13 funciones usan de 5 a 7                                                                                                                                  |
| Reglas puras                     | Parcial              | 13 de 37 archivos de `rules/` lanzan excepciones HTTP de Nest. Es una convención del repo, no un error                                                      |
| Bajo acoplamiento                | Parcial              | `risk`, `reports` y `dashboard` leen vistas de otros módulos: razonable para lectura, pero un cambio de esquema los afecta                                  |

## 5. Pruebas

- Unitarias y e2e: 78,9 % de líneas y 67,0 % de ramas. No incluye las 172 de integración, que cubren los DAO de Prisma.
- Menos cubiertos, sin contar esos DAO: `dashboard` (26 %), `audit` (58 %), `alert-actions` (64 %) y `notifications` (67 %).
- Ninguna prueba usa volumen; por eso R-01 no se había visto. CI no exige una cobertura mínima.

## 6. Orden recomendado

| Orden | Qué                                                                                  | Cuándo          |
| ----- | ------------------------------------------------------------------------------------ | --------------- |
| 1     | R-01: promoción por lotes, dividiendo `execute`, con una prueba de 1.000 estudiantes | Antes del 29    |
| 2     | R-02: no cerrar el periodo con fichas pendientes                                     | Antes del 29    |
| 3     | R-04: bitácora de usuarios en la misma transacción                                   | Antes del 29    |
| 4     | R-05 y R-03: aviso de rechazo y plan de mejora                                       | Si queda tiempo |
| 5     | R-06, pruebas de `dashboard`, dividir DAO y ordenar carpetas                         | Tras la entrega |

R-02 cambia lo que responde la API al cerrar un periodo: conviene avisar al frontend.
