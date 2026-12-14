# Especificación de autorreportes del estudiante (HU-14, PBI 2051) — PROPUESTA

Estado: propuesta. No hay criterios de aceptación aprobados de la PBI 2051 en el repositorio; esta especificación traduce la sección F8 del diseño funcional y marca lo que falta decidir.

## Requisitos confirmados (diseño funcional, F8 y sección 12)

- F8.1: el formulario solo se habilita en las ventanas configuradas por el Administrador (`selfReportWindows` del periodo); fuera de ventana se informa que no está disponible.
- F8.2: escala Siempre, Frecuentemente, A veces, Nunca y 5 niveles con emoji. Máximo un autorreporte por periodo y ventana; si ya envió, se muestra el resultado y se bloquea.
- F8.3: tendencia general (Muy positiva, Positiva, Neutra, En alerta), guardada con su fecha y comparada con la ventana anterior.
- F8.4: «En alerta» crea una alarma para operador y administrador y aporta al riesgo de bienestar.
- F8.5: Administrador y Operador consultan con filtros (fecha, documento, universidad, programa) y exportan con la columna de tendencia.
- F8.6: recordatorios al abrir y antes de cerrar la ventana.
- Sección 11: solo el Estudiante diligencia (`self-report:fill`); el operador ve su IES; el estudiante, su información.

## Reglas implementadas (provisionales donde se indica)

- La identidad (beneficiario e IES) sale de la sesión; el cuerpo no puede elegir estudiante, IES, periodo, ventana, puntaje ni tendencia (`400`).
- Una ventana está abierta desde `startDate` hasta `endDate`, ambos incluidos, con la convención de fechas de Colombia del proyecto.
- Provisional: solo cuentan los periodos `OPEN`.
- Provisional: dos ventanas abiertas a la vez o una ventana abierta sin nombre (o con más de 50 caracteres, el tamaño de `self_reports.window_name`) responden `409`.
- Provisional: debe haber una sola versión activa del formulario; ninguna o varias responden `409`. Si el estudiante respondió otra versión, `409`.
- Las respuestas se validan contra la versión: pregunta desconocida, repetida, valor fuera de su escala u obligatoria sin responder responden `400`.
- Provisional: solo los beneficiarios `ACTIVE` envían.
- La unicidad es por beneficiario, periodo y ventana (no por versión); el duplicado responde `409`, también el concurrente que gana el índice único.
- Tras guardar se publica `self-report.submitted` con la tendencia, para riesgo y alertas.
- Provisional, cerrada por defecto: solo el estudiante que respondió ve sus respuestas; para el resto el detalle trae `answers: null`, y la lista nunca las incluye.
- Un estudiante se identifica por beneficiario e IES; una consulta con otra IES da una página vacía.
- El resultado de un envío previo se muestra aunque el estado del beneficiario cambie después.
- El formulario aplica las mismas comprobaciones que el envío.
- Fuera del alcance: `404`.

## Fuera de esta historia (por confirmar)

- Exportación (F12, sección 9.3).
- Recordatorios (F8.6) y notificaciones.
- Motor de riesgo y gestión de alertas (F11).
- Administración de versiones del formulario.

## Criterios de aceptación propuestos

- Sin sesión: `401`. Sin permiso: `403`. Fuera del alcance: `404`.
- Fuera de ventana: la disponibilidad responde `NO_OPEN_WINDOW`; el formulario y el envío, `409`.
- Envío válido: `201` con la tendencia calculada por el servidor (hoy `501`: faltan la persistencia, la búsqueda del beneficiario y la fórmula).
- Segundo envío en la misma ventana: `409`; la disponibilidad muestra el resultado (`ALREADY_SUBMITTED`).
