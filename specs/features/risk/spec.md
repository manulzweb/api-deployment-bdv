# Motor de riesgo · BDV-010 / #56

El equipo de acompañamiento necesita identificar a quién atender, entender por qué cambió el nivel y consultar la evolución del beneficiario por periodo. El diseño funcional (apartados 8, F11 y 16) deja los umbrales definitivos pendientes de validación por el programa.

## Cálculo

Se calcula por IES, beneficiario y periodo abierto. Cada evaluación reúne cuatro dimensiones y el resultado general. Una observación ausente no aporta puntos. Cero, una nota reprobada y un resultado de inglés negativo son datos válidos. Si una dimensión carece de indicadores evaluables queda en `NO_DATA`, sin puntaje ni tendencia.

Los siguientes valores son **provisionales**. Para cada indicador se toma el nivel más grave entre las condiciones cumplidas. Con datos y sin coincidencias corresponde `MINIMAL`. Cada dimensión toma el peor nivel de sus indicadores.

| Indicador                                           | Alto                   | Moderado  | Bajo                                      |
| --------------------------------------------------- | ---------------------- | --------- | ----------------------------------------- |
| Nota normalizada sobre 100                          | < 64                   | < 76      | < 90                                      |
| Asistencia en %                                     | < 60                   | < 80      | < 90                                      |
| Materias aprobadas en %                             | < 60                   | < 80      | < 100                                     |
| Materias perdidas                                   | ≥ 2                    | ≥ 1       | —                                         |
| Estado académico                                    | Reprobado              | En riesgo | —                                         |
| Inglés cuando aplica                                | —                      | Reprobado | —                                         |
| Bienestar y proyecto de vida, cada uno por separado | < 2                    | < 3       | < 4                                       |
| Último autorreporte                                 | En alerta              | Neutral   | Positivo                                  |
| Plan de condonación                                 | Rechazado o incumplido | Parcial   | Borrador, en revisión o informe entregado |
| Horas realizadas en %                               | < 50                   | < 75      | < 100                                     |
| Evidencias aceptadas                                | —                      | Ninguna   | —                                         |
| Informes de condonación rechazados                  | ≥ 2                    | ≥ 1       | —                                         |
| Entrevistas del periodo (PROVISIONAL)               | —                      | ≥ 3       | ≥ 1                                       |
| Promoción del periodo                               | No promovido           | —         | —                                         |

- **Académico** usa la nota final normalizada o, en su ausencia, la nota disponible según los extremos de la escala de la versión. Para el porcentaje solo cuentan materias aprobadas y reprobadas. La versión académica conserva sus propios criterios de aprobación.
- **Bienestar** usa la valoración mínima física, emocional o social y la tendencia del último autorreporte. Muy positivo vale 0, positivo 1, neutral 2 y en alerta 3. El número de entrevistas usa la banda **provisional** de la tabla: el diseño funcional no la define y el programa debe validarla. El motor no analiza el texto de la entrevista.
- **Proyecto de vida** usa el mínimo de los indicadores de su dimensión, incluidos metas, motivación y plan de acción. Para ambas dimensiones se aceptan valores de 1 a 5 o `LOW`, `MEDIUM` y `HIGH`, que equivalen a 1, 3 y 5. Se ignoran los valores no interpretables.
- **Condonación** usa el estado más grave de los planes. Aprobado, en ejecución y cumplido valen 0. Los niveles bajo, moderado y alto de la tabla valen 1, 2 y 3. Solo se evalúan horas y evidencias al presentar el informe o tener un resultado final. Se toma el mínimo de cumplimiento y de evidencias aceptadas. Si faltan horas comprometidas se usa la suma de las actividades. Se omiten denominadores nulos o de cero.

## Cuándo se calcula

- El autorreporte recalcula el riesgo en la misma transacción en que se guarda. La operación es atómica: si el motor falla, el autorreporte no se guarda y la petición responde `500`.
- Registrar una promoción recalcula el periodo aunque ya esté cerrado.
- El resto de cambios entra en la cola `public.risk_jobs`. Un trabajo que falla se reintenta con espera creciente (de 60 s hasta 1 h) y tras cinco intentos queda con `failed_at` hasta que un cambio lo vuelva a encolar. Los trabajos de beneficiarios fuera de `ACTIVE` y `SUSPENDED` (incluye a los congelados) se descartan sin evaluar, igual que el recálculo manual responde `409`.
- El recálculo manual solo admite beneficiarios activos, aplazados o suspendidos; en otro estado responde `409`.

## Acceso y trazabilidad

- Administrador y supervisor consultan todas las IES. Cada operador consulta y recalcula dentro de su IES. El estudiante solo consulta sus propios resultados en la institución de su cuenta. No recibe la dimensión `CONDONATION`, ni en el panel, porque revelaría un plan rechazado que el operador aún no le ha devuelto. Únicamente el administrador recibe `appliedRules` con las observaciones y umbrales. Para los demás roles el campo queda en `null` en la consulta, el historial y el recálculo.
- `GET /beneficiaries/:beneficiaryId/risk-explanations?periodId=` explica la última evaluación del periodo: indicadores con su valor y el umbral cumplido, contribuciones por dimensión y observaciones críticas. La usan administrador, supervisor y operador (su IES). Es la excepción a la regla anterior: muestra valores y umbrales, sin texto libre. El estudiante recibe `403` y otra IES `404`.
- El administrador también puede recalcular individualmente y es el único que puede consultar o modificar las políticas en la API. El recálculo manual y la configuración exigen un motivo. La bitácora registra al usuario autenticado en la misma transacción.
- La consulta de un beneficiario fuera de alcance responde 404. Las operaciones no permitidas por el rol responden 403. Consultar el historial no dispara un recálculo.

## Reglas por institución

La precedencia de menor a mayor es la siguiente.

1. Bandas provisionales de `risk-defaults.ts`.
2. Reglas de `public.risk_rules` sin versión.
3. Política global de `public.risk_policies`.
4. Reglas de la versión de la ficha académica.
5. Política de la IES.

Cada capa sustituye **todas las bandas del indicador declarado** y conserva las de otros indicadores. La política de la IES define el modo y los pesos si existe. De lo contrario rige la global. Se admiten `<`, `<=`, `>`, `>=`, `=` y `!=`. Las reglas de una versión de modelo de calificación solo admiten indicadores conocidos para su dimensión y un nivel distinto de `NO_DATA`; en otro caso, `400`. Los nombres permitidos por dimensión están en `src/modules/risk/schemas/risk-policy.schema.ts`.

## Resultado general, tendencia y alertas

- El modo inicial `WORST` usa el peor nivel de las dimensiones con peso positivo y datos. Cada dimensión empieza con un peso del 25 %.
- `WEIGHTED` asigna 0, 100/3, 200/3 y 100 puntos de mínimo a alto. Divide la suma ponderada por el peso disponible. Los pesos configurados deben sumar 100. Redondea el puntaje a dos decimales y usa el nivel más cercano salvo que haya umbrales para `OVERALL.score`. Sin contribuciones, el resultado es `NO_DATA`.
- La tendencia compara la gravedad con el corte anterior: la última evaluación del periodo calculada con menos cortes enviados. Si no la hay o no tiene datos, con el último nivel con datos de un periodo anterior por fecha de inicio. Los demás cambios dentro del mismo corte no borran la tendencia. Sin referencia, queda vacía. Se guarda si mejoró, empeoró o permaneció estable.
- Se guarda una serie de cinco filas con la misma fecha, versión, indicadores utilizados y reglas aplicadas. Una repetición idéntica conserva los identificadores y la tendencia. El tablero toma únicamente el último nivel por beneficiario y dimensión.
- Una evaluación general moderada o alta, o una observación crítica (último autorreporte en alerta o beneficiario no promovido), abre o actualiza una alerta `RISK_ESCALATION` por beneficiario y periodo. El motivo reúne el nivel y las observaciones críticas, que quedan en `appliedRules.critical` del resultado general. El nivel bajo o mínimo sin observaciones críticas la cierra, junto con las que hayan quedado abiertas de periodos anteriores. Una alerta de un periodo posterior sustituye a la anterior; el cálculo final de un periodo antiguo no la duplica. `NO_DATA` conserva cualquier alerta abierta. La asignación de tareas y el envío de mensajes pertenecen al flujo de acompañamiento.
- Cada creación, actualización o cierre añade una fila a `alert_history`. Hay como máximo una alerta abierta por beneficiario, tipo y periodo. `notified_at` queda vacío (pendiente de aviso) al crear la alerta, al subir de nivel o al aparecer una observación crítica nueva.
- Una alerta cerrada por una persona no se reabre al recalcular. El motor abre otra solo si el riesgo sube por encima del nivel con el que se cerró, si aparece una observación crítica que no tenía la evaluación de la alerta cerrada, o si antes bajó a bajo o mínimo sin observaciones críticas y volvió a subir.

## Tablero de seguimiento

Lo usan administrador, supervisor y operador; el estudiante no (`403`). El operador solo ve su IES y pedir otra responde `404`.

| Ruta                      | Permiso           | Resultado                                                                                                                                                                     |
| ------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /alerts`             | `students:view`   | Alertas paginadas, de la más antigua a la más reciente. Filtros `status` (por defecto `OPEN`) e `iesId`.                                                                      |
| `GET /alerts/:id/history` | `students:view`   | Cambios de la alerta, del más antiguo al más reciente, paginados.                                                                                                             |
| `POST /alerts/:id/close`  | `students:manage` | Cierra con un `reason` que documenta la acción y lo registra en la bitácora. Si ya estaba cerrada, `409`.                                                                     |
| `GET /dashboard/students` | `students:view`   | Estudiantes activos con semáforo general y por dimensión y tendencia, de mayor a menor riesgo. Filtros `iesId`, `programId`, `periodId` y `level`. Sin evaluación, `NO_DATA`. |

Quedan pendientes de F11: alertas por corte atrasado o autorreporte sin diligenciar, plan de seguimiento con tareas y notificaciones.
