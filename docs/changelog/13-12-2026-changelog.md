# Changelog — 13/12/2026

- HU-14 (autorreportes, PBI 2051): módulo `self-reports` con reglas de ventana (fechas de Colombia), selección de la versión del formulario, validación de respuestas y elegibilidad provisional, servicios de envío y consulta con alcance, mapper, esquemas y controlador propuesto. El controlador no está registrado y `AppModule` no importa el módulo: no se publica ninguna ruta.
- HU-14: la persistencia, la búsqueda del beneficiario y la fórmula de tendencia usan adaptadores pendientes que responden `501`. El envío publica `self-report.submitted` para riesgo y alertas.
- HU-14 (revisión externa): solo el estudiante que respondió ve sus respuestas (provisional; para el resto, `answers: null`); las consultas de un estudiante se limitan también a su IES; la disponibilidad muestra el resultado previo aunque cambie el estado; el formulario aplica las reglas del envío; una búsqueda de beneficiario incoherente falla cerrada con `404`.
- HU-14: `TestApi.signInAsStudent` crea estudiantes con `studentId` para los e2e.
- HU-14: especificación propuesta en `specs/features/self-reports/` y documentación en `docs/hu-14-autorreportes-estudiantes.md`.
