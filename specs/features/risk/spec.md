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

- **Académico** usa la nota final normalizada o, en su ausencia, la nota disponible según los extremos de la escala de la versión. Para el porcentaje solo cuentan materias aprobadas y reprobadas. La versión académica conserva sus propios criterios de aprobación.
- **Bienestar** usa la valoración mínima física, emocional o social y la tendencia del último autorreporte. Muy positivo vale 0, positivo 1, neutral 2 y en alerta 3. El número de entrevistas solo interviene con una regla explícita. El motor no analiza el texto de la entrevista.
- **Proyecto de vida** usa el mínimo de los indicadores de su dimensión, incluidos metas, motivación y plan de acción. Para ambas dimensiones se aceptan valores de 1 a 5 o `LOW`, `MEDIUM` y `HIGH`, que equivalen a 1, 3 y 5. Se ignoran los valores no interpretables.
- **Condonación** usa el estado más grave de los planes. Aprobado, en ejecución y cumplido valen 0. Los niveles bajo, moderado y alto de la tabla valen 1, 2 y 3. Solo se evalúan horas y evidencias al presentar el informe o tener un resultado final. Se toma el mínimo de cumplimiento y de evidencias aceptadas. Si faltan horas comprometidas se usa la suma de las actividades. Se omiten denominadores nulos o de cero.

## Acceso y trazabilidad

- Administrador y supervisor consultan todas las IES. Cada operador consulta y recalcula dentro de su IES. El estudiante solo consulta sus propios resultados en la institución de su cuenta. Únicamente el administrador recibe `appliedRules` con las observaciones y umbrales. Para los demás roles el campo queda en `null` en la consulta, el historial y el recálculo.
- El administrador también puede recalcular individualmente y es el único que puede consultar o modificar las políticas en la API. El recálculo manual y la configuración exigen un motivo. La bitácora registra al usuario autenticado en la misma transacción.
- La consulta de un beneficiario fuera de alcance responde 404. Las operaciones no permitidas por el rol responden 403. Consultar el historial no dispara un recálculo.

## Reglas por institución

La precedencia de menor a mayor es la siguiente.

1. Bandas provisionales de `risk-defaults.ts`.
2. Reglas de `public.risk_rules` sin versión.
3. Política global de `public.risk_policies`.
4. Reglas de la versión de la ficha académica.
5. Política de la IES.

Cada capa sustituye **todas las bandas del indicador declarado** y conserva las de otros indicadores. La política de la IES define el modo y los pesos si existe. De lo contrario rige la global. Se admiten `<`, `<=`, `>`, `>=`, `=` y `!=`. Los nombres permitidos por dimensión están en `src/modules/risk/schemas/risk-policy.schema.ts`.

## Resultado general, tendencia y alertas

- El modo inicial `WORST` usa el peor nivel de las dimensiones con peso positivo y datos. Cada dimensión empieza con un peso del 25 %.
- `WEIGHTED` asigna 0, 100/3, 200/3 y 100 puntos de mínimo a alto. Divide la suma ponderada por el peso disponible. Los pesos configurados deben sumar 100. Redondea el puntaje a dos decimales y usa el nivel más cercano salvo que haya umbrales para `OVERALL.score`. Sin contribuciones, el resultado es `NO_DATA`.
- La tendencia compara la gravedad con la última evaluación del periodo. Si falta un nivel comparable, se busca el último nivel con datos de un periodo anterior por fecha de inicio. Sin referencia, la tendencia queda vacía. Se guarda si mejoró, empeoró o permaneció estable.
- Se guarda una serie de cinco filas con la misma fecha, versión, indicadores utilizados y reglas aplicadas. Una repetición idéntica conserva los identificadores y la tendencia. El tablero toma únicamente el último nivel por beneficiario y dimensión.
- Una evaluación general moderada o alta abre o actualiza una alerta `RISK_ESCALATION` por beneficiario y periodo. El nivel bajo o mínimo la cierra. `NO_DATA` conserva cualquier alerta abierta. La asignación de tareas y el envío de mensajes pertenecen al flujo de acompañamiento.
