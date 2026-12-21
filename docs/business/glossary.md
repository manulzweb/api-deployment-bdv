# Glosario

> Rama documentada: `feature/mvp-pendientes` · Commit: `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

| Término                      | Identificador en código             | Significado                                                                                                                                     |
| ---------------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Acta / registro de cierre    | `closure`                           | Registro que certifica un plan cumplido y pasa al becario a condonado. No es un documento generado.                                             |
| Alerta                       | `Alert`, `AlertType`                | Aviso por subida de riesgo, corte faltante o autorreporte faltante.                                                                             |
| Autorreporte                 | `SelfReport`                        | Cuestionario que el becario responde en ventanas de marzo, junio, septiembre y diciembre.                                                       |
| Becario / beneficiario       | `Beneficiary`                       | Estudiante con la beca.                                                                                                                         |
| Bienestar y proyecto de vida | `WellbeingIndicator`                | Indicadores que registra el operador.                                                                                                           |
| Bitácora                     | `audit_logs`                        | Registro de cambios de solo inserción.                                                                                                          |
| Condonación                  | `CONDONED`                          | Estado final cuando el becario cumplió su plan.                                                                                                 |
| Convocatoria / cohorte       | `cohortYear`                        | Año de la convocatoria de la beca.                                                                                                              |
| Corte                        | `CutoffGrade`, `gradeCutoffWindows` | Evaluación parcial dentro del periodo, con su ventana de carga.                                                                                 |
| Estado del becario           | `BeneficiaryStatus`                 | `ACTIVE`, `DEFERRED` (aplazado), `SUSPENDED`, `BENEFIT_LOST` (perdió el beneficio), `WITHDRAWN` (retirado), `GRADUATED` (egresado), `CONDONED`. |
| Evidencia                    | `Evidence`                          | Archivo soporte, versionado, que se acepta o rechaza.                                                                                           |
| Ficha de seguimiento         | `TrackingRecord`                    | Registro de un becario en un periodo: cortes, asistencia, inglés, observaciones.                                                                |
| IES                          | `Ies`                               | Institución de educación superior.                                                                                                              |
| Modelo de calificación       | `GradingModel` y versiones          | Escala, nota mínima, componentes y reglas de promoción; asignable a una IES o a un programa.                                                    |
| Nota normalizada             | `normalizedGrade`                   | Nota llevada a una escala común para comparar entre IES.                                                                                        |
| Periodo académico            | `AcademicPeriod`                    | Intervalo programado, abierto o cerrado (`SCHEDULED`, `OPEN`, `CLOSED`).                                                                        |
| Plan de condonación          | `CondonationPlan`                   | Actividades que el becario se compromete a realizar, con versiones y revisión.                                                                  |
| Promoción                    | `Promotion`                         | Paso al semestre siguiente tras evaluar las reglas.                                                                                             |
| Riesgo / semáforo            | `RiskLevel`                         | `NO_DATA`, `MINIMAL`, `LOW`, `MODERATE`, `HIGH`, por dimensión y general.                                                                       |
| Esquema de IES               | `ies_<code>`                        | Esquema PostgreSQL propio de cada IES.                                                                                                          |
