# Especificación de modelos de calificación (HU-03 / BDV-003)

Fuente: backlog de backend, EP-BE-03 (HU-BE-03.1 a 03.3), y la sección 4 del diseño funcional. La herencia (HU-BE-03.5) y el cálculo (HU-BE-03.6) son de otras historias (BDV-004 y BDV-009).

## Modelo de datos (versión B, sin cambios)

- `grading_models`: cabecera con código único y tipo (`CUTOFFS` o `SINGLE_GRADE`).
- `grading_model_versions`: escala, decimales, nota mínima, umbral de riesgo, periodicidad, asistencia, inglés, méritos y materias perdidas. Estados `DRAFT` → `PUBLISHED` (→ `ARCHIVED`).
- `cutoff_configs` o `single_grade_configs`: una sola configuración por versión, según el tipo.
- `grading_model_components`: los cortes o notas (posición 1 a 6 en cortes, 1 a 5 en notas; nombre y peso).
- `promotion_rules` y `risk_rules`: reglas propias de la versión (`version_id` nulo = regla global).
- `ies_grading_models`: qué versión usa una IES, o uno de sus programas, desde un periodo.

Correspondencia con el catálogo del diseño funcional:

| Plantilla | Tipo           | Configuración                               |
| --------- | -------------- | ------------------------------------------- |
| M1        | `CUTOFFS`      | `gradeType: WEIGHTED` (pesos que suman 100) |
| M2        | `CUTOFFS`      | `gradeType: CUMULATIVE`                     |
| M3        | `CUTOFFS`      | `gradeType: PROGRESS`, `projectProgress`    |
| M4        | `SINGLE_GRADE` | `mode: DIRECT` (una nota)                   |
| AVERAGE   | `SINGLE_GRADE` | `mode: AVERAGE`, 2 a 5 notas                |

M5 (por créditos), M6 (escala cualitativa) y M7 (personalizado) quedan fuera del MVP.

## Requisitos

- Las plantillas se consultan y su `body` es un cuerpo válido para crear un modelo.
- El ADMIN crea un modelo con su versión 1 en `DRAFT`, en una sola transacción, con código único sin distinguir mayúsculas.
- El ADMIN crea una revisión con `POST /grading-model-versions` y `{ sourceVersionId, reason }`. Solo la última versión publicada puede originar el siguiente borrador. Se copian las configuraciones y reglas con identificadores nuevos y se registra el motivo. Una revisión concurrente responde `409`. Publicar y asignar siguen siendo acciones separadas.
- Un `DRAFT` se edita reemplazando todo su contenido; una versión `PUBLISHED` no cambia (`409`; el trigger de la base de datos es la red de seguridad).
- Publicar valida las reglas bloqueantes y guarda quién y cuándo publicó.
- Las listas se paginan (`{ data, meta }`) y las plantillas son el recurso `/grading-model-templates`.
- Al asignar, las fichas editables sin notas de periodos abiertos se actualizan dentro de la transacción. Si tienen notas se exige `gradedRecords` (`KEEP` o `REQUEST_REVIEW`) y motivo. La solicitud de revisión queda en auditoría y conserva las notas y versión hasta su revisión. La asignación específica del programa prevalece sobre la general.
- Una versión `PUBLISHED` se pone en vigor para una IES (o un programa) desde un periodo; la asignación anterior del mismo destino termina donde empieza la nueva.
- La primera asignación activa la IES (`DRAFT` → `ACTIVE`) y desde entonces `PATCH /ies/:id` puede pasarla a `ACTIVE`.

## Reglas

Al guardar un borrador (`400`), las mismas que los CHECK de la migración:

- En creación y edición se admiten hasta cinco reglas de promoción y cinco de riesgo. El umbral se deriva de la nota aprobatoria.
- `scaleMin = 0 < scaleMax <= 100`; `passingGrade`, `riskThreshold` y `englishPassingGrade` dentro de la escala.
- `minAttendancePct`, `englishPassingGrade` y `maxFailedSubjects` solo cuando se siguen.
- `CUTOFFS` exige `cutoffConfig`; `SINGLE_GRADE`, `singleGradeConfig`. `projectProgress` solo con `PROGRESS`.
- `DIRECT`: una nota, sin `averageType`. `AVERAGE`: 2 a 5 notas y `averageType`.
- 1 a 6 cortes (`CUTOFFS`), con nombres únicos; la posición es el orden en que llegan.
- Solo los cortes ponderados y el promedio ponderado llevan `weightPct`.

Al publicar (`400`): además, en los modelos con pesos, cada componente tiene peso y suman exactamente 100,00.

Al asignar:

- Versión `PUBLISHED` (`409` si no).
- El periodo existe (`404`). Ni él ni ningún periodo posterior está cerrado, para todas las IES o solo para esa (`period_ies_configs.closed`) (`409`): la asignación los cubre y un periodo cerrado no se recalcula con otra versión.
- El periodo empieza después de todos los anteriores del mismo destino (`409`).

## Permisos

- Plantillas, alta, edición y publicación: `grading-model:configure` y además rol `ADMIN` (`403`), porque el catálogo es común a todas las IES.
- Asignar: `grading-model:configure`, IES dentro del alcance (`404`) y `canConfigureGradingModel` (ADMIN, u operador si su IES delega; `403`).
- Consultas: cualquier usuario autenticado; las asignaciones, solo dentro del alcance.

## Criterios de aceptación

- Código duplicado: `409`.
- Contenido incoherente o pesos que no suman 100 al publicar: `400` con la lista de problemas.
- Editar o publicar una versión que no es `DRAFT`: `409`.
- Asignar un `DRAFT`, en un periodo cerrado o que no avanza: `409`.
- Un operador no edita el catálogo (`403`) ni ve las asignaciones de otra IES (`404`).
- Alta, edición, publicación y asignaciones quedan en la bitácora.
