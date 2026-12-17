# Changelog — 17/12/2026

- **HU-14, revisión de autorreportes (rama `feature/hu-14-student-self-reports`):**
  - Corregido: el detalle de un autorreporte (`GET /self-reports/:id`) ya no envía puntajes al estudiante. El `ADMIN` recibe `form` con `scored` y `score`; el estudiante recibe la misma forma que en la disponibilidad, sin la escala. En OpenAPI, `form` pasa a tener dos formas (`anyOf`). Cambio de contrato autorizado.
  - Corregido: cada versión del cuestionario guarda una copia inmutable de sus preguntas (texto, tipo, orden, obligatoriedad, condición, si puntúa, opciones y puntajes) en la columna existente `self_report_forms.questions`, sin migración. Un autorreporte conserva las preguntas, opciones, puntajes y tendencia de su versión aunque cambie el banco. Una versión publicada sin puntajes no se puede responder aunque el banco reciba la escala: hay que publicar otra.
  - Cambiado: `SelfReportFormCatalog` ya no lee el banco para armar versiones (la resolución con el banco vivo, `rules/form-resolution.ts`, se descartó antes de confirmarse). El comentario de `SelfReportForm` en `prisma/schema.prisma` describe la copia; no cambia el SQL.
  - Seeds: `sim-form-2` guarda su copia y la tendencia de los reportes de demostración se calcula con esa copia.
  - Verificado: los autorreportes del formato antiguo son solo sintéticos (seeds); la escala de demostración solo se carga en desarrollo y pruebas; volver a ejecutar los seeds no cambia tendencias ni pisa un puntaje aprobado; el XLSX `DETAILED` abre en Excel y conserva los documentos como texto.
  - Pendiente del Product Owner: escala y umbrales oficiales, condición de Q16 respecto de Q15 y las demás decisiones de `docs/hu-14-autorreportes-estudiantes.md`, sección 13.
  - Pruebas: 252 unitarias del módulo, 38 e2e, 33 de integración y 7 de seeds.
