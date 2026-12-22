# Privacidad y protección de datos personales

> **CONFIDENCIAL.** Documento de una auditoría de seguridad autorizada. Uso restringido al equipo del proyecto y a quienes éste autorice. No contiene secretos ni datos personales reales (los seeds usan datos ficticios).
>
> **Aviso jurídico.** Este documento no es una certificación ni una opinión jurídica. Las referencias a la Ley 1581 de 2012 y al Decreto 1377 de 2013 (hoy compilado en el Decreto Único Reglamentario 1074 de 2015) están **No verificadas** contra fuente oficial: los intentos de consulta a `secretariasenado.gov.co` y `funcionpublica.gov.co` fallaron (tiempo agotado y certificado no verificable). Se citan de conocimiento general y deben confirmarse con el asesor jurídico.
>
> Versiones: `main` @ `4c8631c`, `origin/develop` @ `f967dee`. Estados: Confirmado, Potencial, Mitigado, No verificado, No aplicable.

## 1. Contexto de riesgo

La plataforma trata datos de becarios (posibles menores de 18 años en los primeros semestres, según `originSchool` y semestre inicial; la fecha de nacimiento no se modela) y, en `develop`, datos de bienestar físico y emocional, autorreportes psicosociales, alertas de riesgo y documentos de evidencia que pueden ser médicos. Estos datos son probablemente sensibles o de especial protección (Ley 1581, arts. 5 y 7: No verificado). El análisis es estático; no se revisó ningún dato real.

## 2. Inventario de datos personales y sensibles

Clasificación propuesta: P = personal, PS = sensible (salud o psicosocial), M = menor potencial, F = financiero-académico.

| Tabla.campo                                                                                            | Clase                       | `main`     | `develop` | Notas                                            |
| ------------------------------------------------------------------------------------------------------ | --------------------------- | ---------- | --------- | ------------------------------------------------ |
| `user`: correo, nombre, estado, rol, IES, `studentId`                                                  | P                           | Sí         | Sí        | Cuentas de personal y estudiantes                |
| `session`: `ipAddress`, `userAgent`, token                                                             | P / credencial              | Sí         | Sí        | Sin retención definida                           |
| `verification` (tokens de reset e invitación)                                                          | credencial                  | Sí         | Sí        | Purga solo al reset                              |
| `audit_logs`: usuario, estudiante, valor anterior y nuevo, motivo                                      | P (+PS en `develop`)        | Sí         | Sí        | Inmutable (DB-006, DP-003)                       |
| `beneficiaries`: nombre, documento, correo, teléfono, colegio de origen                                | P, M potencial              | Sí         | Sí        | PII completa en respuestas (PV-004)              |
| `beneficiaries.sex` (incluye OTHER/NOT_REPORTED)                                                       | P                           | Sí         | Sí        | DP-014                                           |
| `beneficiary_status_history.reason`                                                                    | P (texto libre)             | Sí         | Sí        | Puede contener motivos de salud                  |
| `tracking_records`: notas, asistencia, méritos, observaciones, recomendaciones                         | F; texto libre PS potencial | Solo BD    | API       | Visibles a SUPERVISOR (DP-008)                   |
| `wellbeing_indicators`: valor, escala, notas                                                           | **PS**                      | No existía | Sí        | ADMIN y operador de la IES                       |
| `self_reports`, `self_report_answers` (sueño, alimentación, servicios médicos, ánimo, apoyo emocional) | **PS**                      | No existía | Sí        | Detalle solo ADMIN o el propio estudiante        |
| `interviews.content` (rol GUARDIAN)                                                                    | **PS potencial**            | Solo BD    | Sin API   | Clasificar y cifrar antes de exponer             |
| `risk_assessments` (dimensiones WELLBEING, LIFE_PROJECT)                                               | **PS derivado**             | No existía | Sí        | `applied_rules` solo ADMIN                       |
| `alerts`, `alert_actions`, `alert_history`, `tasks` (texto libre)                                      | PS potencial                | No existía | Sí        | DP-003                                           |
| `condonation_plans` y versiones, actividades y ejecuciones (descripciones)                             | P (libre)                   | No existía | Sí        |                                                  |
| `evidences` y archivos (PDF, Word, imágenes)                                                           | P; PS potencial             | No existía | Sí        | Sin cifrado ni cuota; EXIF no eliminado (DX-003) |
| `report_exports` (`filters`, `file_data`)                                                              | P / PS derivado             | No existía | Sí        | `bytea`, 24 h (DP-007)                           |
| `idempotency_keys.response`                                                                            | P mínimo                    | No existía | Sí        | 24 h (DV-021)                                    |
| `risk_jobs.last_error`                                                                                 | técnico, posible PII        | No existía | Sí        | Sin retención (DP-017)                           |

## 3. Matriz de acceso a datos sensibles por rol (develop, según código)

| Recurso                                           | ADMIN                  | SUPERVISOR          | IES_OPERATOR (su IES) | STUDENT (propio)            |
| ------------------------------------------------- | ---------------------- | ------------------- | --------------------- | --------------------------- |
| Indicadores de bienestar (valor y notas)          | Ver                    | 403                 | Ver y registrar       | 403                         |
| Nivel de riesgo por dimensión (incluye WELLBEING) | Sí, con `appliedRules` | Sí                  | Sí                    | Sí, sin reglas              |
| `risk-explanations` (valores `actual`)            | Sí                     | **Sí (DP-005)**     | Sí                    | 403                         |
| Autorreporte: metadatos y tendencia               | Sí                     | Sí                  | Sí                    | Propio                      |
| Autorreporte: respuestas y puntajes               | Respuestas y puntajes  | No                  | No                    | Propias, sin puntajes       |
| Exporte de autorreportes DETAILED                 | Sí                     | 403                 | 403                   | n/a                         |
| Exportes SUMMARY y `report-exports`               | Sí                     | Sí                  | Sí (su IES)           | 403                         |
| Evidencias (listar y descargar)                   | Sí                     | Sí (`PLAN_APPROVE`) | Sí                    | Propias                     |
| Beneficiarios con PII completa                    | Sí                     | Sí                  | Su IES                | Lista vacía; detalle propio |
| Bitácora (`audit-entries`)                        | Sí                     | No                  | No                    | No                          |

## 4. Estado por tema

| ID                       | Tema                                                                                                                                                                                         | Sev.    | `main`                                               | `develop`                                              |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ---------------------------------------------------- | ------------------------------------------------------ |
| PV-002 / DP-002          | Sin registro de autorización, finalidad ni tratamiento especial de menores; no hay campo, tabla ni versión de aviso de privacidad; `docs/business/overview.md` lo reconoce "No implementado" | P2      | **Potencial** (datos de bienestar aún no operativos) | **Confirmado** (ya hay datos de salud y psicosociales) |
| PV-001 / DP-011          | Oráculo de existencia de documento y correo entre IES (alta, `import/validate`, 1000 filas)                                                                                                  | P2 / P3 | **Confirmado**                                       | **Confirmado**                                         |
| DB-006 / LG-005 / DP-003 | PII y texto libre en bitácora inmutable; `sanitize` solo cubre credenciales                                                                                                                  | P3 / P2 | **Confirmado**                                       | **Confirmado y ampliado**                              |
| DP-004                   | Documento de identidad en query string y copia en bitácora de exportes                                                                                                                       | P3      | No aplicable                                         | **Confirmado**                                         |
| PV-003 / DP-010          | Sin supresión, rectificación ni retención; todas las FK en `RESTRICT`                                                                                                                        | P3      | **Confirmado**                                       | **Confirmado**, más tablas                             |
| DX-014                   | Documento de identidad en la ruta de archivos; sin borrado ni retención de evidencias                                                                                                        | P3      | No aplicable                                         | **Confirmado**                                         |
| PV-004                   | PII amplia en respuestas por diseño, sin enmascarar (listados de hasta 100)                                                                                                                  | P3      | **Confirmado**                                       | **Confirmado**                                         |
| PV-005                   | Celdas pequeñas en el dashboard (filtros combinables; sin umbral k)                                                                                                                          | P3      | **Potencial**                                        | **Agravado** (incluye `risk.byDimension`)              |
| DP-001 / LG-007 / DV-010 | Lecturas de bienestar, riesgo y autorreportes sin bitácora de acceso                                                                                                                         | P3 / P2 | **Confirmado** (LG-007)                              | **Confirmado** (DP-001 P2)                             |
| DP-005                   | SUPERVISOR lee valores de bienestar vía `risk-explanations`; contradice D-4 y `specs/security.md`; un test lo afirma como permitido                                                          | P2      | No aplicable                                         | **Confirmado**                                         |
| DV-015                   | El exporte RISK expone bienestar y texto libre a roles sin `WELLBEING_VIEW`                                                                                                                  | P3      | No aplicable                                         | **Potencial** (política)                               |
| DP-006                   | Sin cifrado en reposo de columnas sensibles, archivos ni exportes                                                                                                                            | P2      | No aplicable                                         | **Confirmado** (infraestructura No verificado)         |
| DP-007                   | Descarga de exportes sin auditar; SUMMARY incluye tendencia psicosocial                                                                                                                      | P3      | No aplicable                                         | **Confirmado**                                         |
| DP-008                   | Observaciones y méritos visibles a SUPERVISOR; alertas con nombre                                                                                                                            | P3      | Solo BD                                              | **Confirmado**                                         |
| DP-009                   | El correo de alerta incluye el nombre del estudiante; el motivo no se envía (correcto)                                                                                                       | P3      | No aplicable                                         | **Confirmado**                                         |
| DP-012                   | Caché Redis con `AuthUser` (correo, nombre, rol)                                                                                                                                             | P3      | No aplicable                                         | **Potencial**                                          |
| DP-013                   | Evidencias con posibles documentos médicos; lectura por `PLAN_APPROVE` a todo beneficiario; sin clasificación ni cuota                                                                       | P3      | No aplicable                                         | **Potencial**                                          |
| DP-014 / DP-015          | `sex` como dato analítico; `interviews` sin API                                                                                                                                              | P4      | Parcial                                              | **Confirmado**                                         |
| PV-006 / DP-016          | Seeds ficticios; manual en PDF de 18 MB sin revisar                                                                                                                                          | P4      | **Confirmado** (ficticio)                            | **Confirmado**; PDF No verificado                      |
| PV-007                   | Contenido de correos y revocación de sesiones tras reset                                                                                                                                     | P4      | **Confirmado** (token en query, de un solo uso)      | **Mitigado** (revocación)                              |
| LG-008 / DP-017          | Posible PII en logs de errores no controlados (sin filtro global de excepciones)                                                                                                             | P3      | **Potencial**                                        | **Potencial**                                          |

## 5. Referencia normativa (No verificado)

| Obligación (resumen)                                                | Fuente citada         | Estado                              |
| ------------------------------------------------------------------- | --------------------- | ----------------------------------- |
| Finalidad, acceso restringido, seguridad y confidencialidad         | Ley 1581/2012, art. 4 | No verificado contra fuente oficial |
| Datos sensibles                                                     | Ley 1581/2012, art. 5 | No verificado                       |
| Derechos del titular: acceso, rectificación, supresión              | Ley 1581/2012, art. 8 | No verificado                       |
| Autorización previa                                                 | Ley 1581/2012, art. 9 | No verificado                       |
| Niños, niñas y adolescentes                                         | Ley 1581/2012, art. 7 | No verificado                       |
| Política de tratamiento y autorización (compilado en DUR 1074/2015) | Decreto 1377/2013     | No verificado                       |
| Registro Nacional de Bases de Datos                                 | Normativa de la SIC   | No verificado: confirmar si aplica  |

Quedan **fuera del alcance** y requieren a un responsable jurídico: definición de responsable y encargado, transferencia o transmisión a las IES, redacción del aviso, tiempos de retención y registro en el RNBD.

## 6. Recomendaciones técnicas

1. Tabla `data_authorizations` (beneficiario, versión del aviso, fecha, canal, representante legal si es menor, estado y revocación) y campo de fecha de nacimiento; bloquear el registro de bienestar y autorreportes sin autorización vigente.
2. Bitácora sin texto libre ni PII: allowlist por entidad, solo nombres de campo o máscaras, códigos de motivo (patrón `hasNotes` de `wellbeing.service.ts`).
3. Auditoría de lectura (metadatos, no valores) para bienestar, detalle de autorreporte, `risk-explanations`, acciones de alerta y descargas de exporte.
4. Decidir con producto y jurídico si el supervisor puede ver niveles de bienestar; ajustar `risk-explanations` y el reporte RISK, y alinear `specs/security.md` y los tests.
5. Cifrado en reposo (volumen y base) y cifrado de campo para notas y respuestas abiertas; carpeta de evidencias por `beneficiaryId` (UUID), no por documento.
6. Proceso de anonimización y retención por tabla; umbral k >= 5 en el dashboard; mensaje genérico en el correo de alertas y en duplicados entre IES.

## 7. No verificado

Fuentes legales oficiales; autorizaciones y avisos reales fuera del repositorio; cifrado de disco y copias de seguridad; contenido del manual en PDF; datos reales de producción (no se accedió a ninguno).
