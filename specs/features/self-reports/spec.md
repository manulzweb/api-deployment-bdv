# Especificación de autorreportes del estudiante (HU-14, PBI 2051)

Estado: implementada y publicada (16/12/2026; revisada el 17/12/2026). Falta aprobar la escala oficial de puntuación; el detalle técnico está en `docs/hu-14-autorreportes-estudiantes.md`.

## Requisitos confirmados (diseño funcional, F8, sección 9.3 y sección 11)

- F8.1: el formulario solo se habilita en las ventanas configuradas por el Administrador (`selfReportWindows` del periodo).
- F8.2: un autorreporte por periodo y ventana; si ya envió, se muestra el resultado y se bloquea.
- F8.3: tendencia general (Muy positiva, Positiva, Neutra, En alerta), guardada con su fecha.
- F8.4: «En alerta» alimenta alertas y riesgo de bienestar (consumidores en F11).
- F8.5 y 9.3: Administrador y Operador consultan con filtros (fecha, documento, universidad, programa) y exportan (fecha, estudiante, tendencia, universidad, programa y respuestas). La bitácora registra cambios y exportaciones.
- Sección 11: solo el Estudiante diligencia (`self-report:fill`).
- HU-14: banco de 26 preguntas predefinidas; el Administrador habilita cualquier subconjunto; tipos de respuesta de frecuencia, intensidad, binaria y texto abierto.

## Reglas implementadas

- Banco y opciones en `public` (`self_report_questions`, `self_report_options`), cargados por migración. Respuestas en `self_report_answers` de cada IES, una fila por pregunta.
- La configuración crea una versión nueva de `self_report_forms` (las anteriores se conservan) y solo la hace el `ADMIN` (`self-report:configure`). Cada versión guarda una copia inmutable de sus preguntas, opciones y puntajes: un cambio posterior del banco no altera las versiones publicadas ni los reportes que las respondieron.
- Una pregunta condicionada (Q18) exige su pregunta madre en la versión y solo se responde si se eligió la opción que la habilita.
- La identidad sale de la sesión; el cuerpo no elige estudiante, IES, periodo, ventana, puntaje ni tendencia (`400`).
- Tendencia = promedio de los puntajes de las respuestas que puntúan, clasificado por las bandas de la versión. Sin respuestas que puntúen: `null`. Sin escala completa: `FORM_NOT_READY` y `409`. Nunca `501` ni `NEUTRAL` por defecto.
- Unicidad por beneficiario, periodo y ventana con el índice único (`409`, también ante concurrencia).
- Envío, respuestas y bitácora en una transacción de la IES; el evento `self-report.submitted` sale después del commit y sin respuestas.
- Respuestas visibles para el `ADMIN` y el estudiante dueño (provisional); el resto ve metadatos y tendencia. Los puntajes (`scored`, `score`) solo llegan al `ADMIN`: el estudiante ve las preguntas y sus respuestas sin la escala. La exportación `DETAILED` es solo del `ADMIN`.
- Provisionales: solo periodos `OPEN`, solo beneficiarios `ACTIVE`, ventanas del periodo para todas las IES.
- Fuera del alcance: `404`.

## Fuera de esta historia

- Recordatorios (F8.6).
- Motor de riesgo y alertas (F11): consumidores de `self-report.submitted`.
- Comparación con la ventana anterior (pendiente de regla).
- Una condición de Q16 sobre Q15 (no definida en el diseño ni en `auto-reportes.xlsx`).
- Edición de puntajes y bandas desde la API (se fijan por migración o script aprobado).

## Criterios de aceptación propuestos

- Sin sesión: `401`. Sin permiso: `403`. Fuera del alcance: `404`.
- El administrador lista el banco, habilita preguntas (`201` + `Location`) y consulta versiones; una selección inválida responde `400`.
- Fuera de ventana: `NO_OPEN_WINDOW`; el envío, `409`.
- Sin escala aprobada: `FORM_NOT_READY`; el envío, `409`.
- Envío válido: `201` + `Location`, con la tendencia calculada por el servidor y una fila por respuesta.
- Segundo envío en la misma ventana: `409`; la disponibilidad muestra el resultado (`ALREADY_SUBMITTED`).
- Lista con filtros, detalle con respuestas para el administrador y exportación XLSX resumida (y detallada para el administrador), auditada.
- El detalle del estudiante no trae puntajes ni bandas.
- Un autorreporte conserva las preguntas, opciones, puntajes y tendencia de su versión aunque cambie el banco.
