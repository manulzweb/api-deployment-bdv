# Reglas del diseño funcional y la base de datos

Compara las reglas de `docs/diseno-funcional/diseno-funcional-v1.0.md` con lo que la base de datos impide por sí misma. Una regla en la base de datos se cumple aunque alguien escriba sin pasar por la API.

- ✅ **Ya estaba** en el esquema.
- 🆕 **Añadida** en la migración `20261215000000_grading_rules` (`public`) y en `20261215000100_grading_rules` (esquema de cada IES). Los `CHECK` son `NOT VALID`: las filas anteriores se revisan cuando cambian.
- 🔷 **De la API:** depende del usuario, de un cálculo o de un texto que la base de datos no puede juzgar.
- ⬜ **Pendiente:** necesita una decisión o una tabla nueva.

## Cómo se limita el número de cortes

1. La IES elige su número de cortes, de 1 a 6 (`cutoff_configs.cutoff_count`), y crea una fila por corte.
2. La versión solo se publica si tiene exactamente esos cortes. Al publicarla se bloquean la versión, su configuración y sus cortes.
3. La ficha de un estudiante solo acepta un modelo asignado a su IES y programa.
4. Cada nota debe apuntar a un corte del modelo de su ficha. Si la IES eligió 3, no existe un cuarto corte al que apuntar.

Para pasar de 3 a 4 cortes se crea una versión nueva, vigente desde un periodo.

## Modelo de calificación

| Regla                                                                 | Sección  | Estado                                             |
| --------------------------------------------------------------------- | -------- | -------------------------------------------------- |
| De 1 a 6 cortes por periodo                                           | 4.2      | 🆕 (antes el máximo era 5)                         |
| El modelo publicado tiene exactamente los cortes que declara          | 4.2, F1  | 🆕                                                 |
| Los pesos suman 100 % para poder publicar                             | F1.4, 12 | 🆕                                                 |
| Escala coherente y nota mínima dentro de la escala                    | F1.4     | ✅                                                 |
| Una versión publicada no se edita                                     | 4.6, 12  | ✅ la versión; 🆕 sus cortes, configuración y tipo |
| Solo se asigna a una IES una versión publicada                        | F1.7     | 🆕                                                 |
| El ajuste por programa es de un programa de la misma IES              | F1.8     | 🆕                                                 |
| La IES pasa a «Activa» al publicar su modelo                          | F1.7     | 🔷 ya existe (IES-005, IES-006)                    |
| Solo el administrador, o el operador con permiso, configura el modelo | 4.1, 11  | 🔷                                                 |
| Simulador antes de publicar                                           | 4.6      | 🔷 fase 2                                          |
| Escala cualitativa con tabla de equivalencias (M6)                    | 4.2, 4.3 | ⬜ fase 2: no hay tabla de equivalencias           |

## Ficha de seguimiento y notas

| Regla                                                   | Sección    | Estado                                            |
| ------------------------------------------------------- | ---------- | ------------------------------------------------- |
| Una ficha por estudiante y periodo                      | 12         | ✅                                                |
| La ficha usa un modelo asignado a su IES y programa     | 4.6, F3.2  | 🆕                                                |
| Cada nota es de un corte del modelo de la ficha         | 4.1, F4    | 🆕                                                |
| El modelo no cambia si la ficha ya tiene notas          | 4.6        | 🆕                                                |
| Notas dentro de la escala                               | F4.2, 14.4 | 🆕                                                |
| No se puede saltar un corte                             | F4.2       | 🆕 al enviarlo                                    |
| El porcentaje de avance es creciente                    | 4.4, F4.2  | 🆕 al enviarlo                                    |
| Asistencia de 0 a 100 %                                 | F4.4       | ✅                                                |
| Un corte enviado se bloquea; se corrige solo con motivo | F4.7, 13   | 🆕 se reabre con `correction_reason`              |
| Las correcciones conservan el valor anterior            | F4, 12     | 🔷 en la bitácora (`audit_logs`)                  |
| Corte «Sin calificar» con motivo                        | 13         | ✅ el motivo; 🆕 no puede tener nota              |
| Fecha del corte dentro del periodo                      | F4.2       | 🔷 la API debe comparar en hora de Colombia       |
| Ningún dato calculado se digita                         | F4.2, 12   | 🔷 la API no acepta esos campos                   |
| Aviso por variación brusca entre cortes                 | F4         | 🔷 es un aviso, no un bloqueo                     |
| Nota por corte de cada asignatura (M5)                  | 4.3        | ⬜ fase 2: `subject_records` guarda una sola nota |

## Cierre y promoción

| Regla                                                           | Sección    | Estado                                                  |
| --------------------------------------------------------------- | ---------- | ------------------------------------------------------- |
| No se cierra una ficha con cortes pendientes                    | F5.1       | 🆕 cuenta los obligatorios                              |
| Observaciones obligatorias en «En riesgo» y «Reprobado»         | F4.6, 12   | 🆕 al solicitar el cierre                               |
| Ficha cerrada bloqueada; se devuelve con comentarios            | F5.3, F5.4 | 🆕                                                      |
| Periodo cerrado (general o por IES) sin cambios hasta reabrirlo | F2.5, 12   | 🆕 en fichas, notas, asignaturas, inglés y bienestar    |
| Quien no cumple mantiene el semestre                            | F6.5       | 🆕                                                      |
| Una promoción excepcional tiene quién la aprobó                 | F6.4       | 🆕                                                      |
| El semestre solo cambia por promoción o corrección autorizada   | F3.4       | 🔷                                                      |
| El semestre no supera la duración del programa                  | F6         | ⬜ decidir qué pasa con quien repite el último semestre |

## Estudiantes, autorreportes y plan de condonación

| Regla                                                     | Sección  | Estado                                                      |
| --------------------------------------------------------- | -------- | ----------------------------------------------------------- |
| Documento único en todo el programa                       | F3.1     | ✅                                                          |
| El programa del estudiante es de su IES                   | 12       | 🆕                                                          |
| Transiciones de estado permitidas                         | 5.1      | ⬜ decidir a qué estado vuelve «Perdió beneficio» (BEN-006) |
| Un autorreporte por ventana                               | F8.2, 12 | ✅                                                          |
| Autorreporte solo en marzo, junio, septiembre y diciembre | F8.1     | 🔷 las ventanas son configurables                           |
| Plan con fechas coherentes y fecha de aprobación          | F9       | ✅                                                          |
| Observaciones obligatorias al rechazar un plan            | F9.4, 12 | 🆕                                                          |
| Un plan no se solapa con otro activo                      | F9.2     | ⬜ decidir qué estados cuentan como activo                  |
| En revisión o aprobado, el plan no se edita               | F9       | ⬜ para la historia del plan de condonación                 |
| Comentario obligatorio al rechazar una evidencia          | F10.4    | ✅                                                          |
| Tamaño máximo de la evidencia (por ejemplo, 10 MB)        | F10.2    | ⬜ punto 8 de la sección 16, sin definir                    |
| La bitácora no se modifica ni se borra                    | 12       | ✅                                                          |

## Lo que debe hacer la API

- Devolver solo los cortes del modelo de la ficha: con 3 cortes, el frontend recibe 3.
- Tomar la IES de la sesión, nunca de la petición.
- Validar antes que la base de datos y responder `400` o `409` con un mensaje claro. Las reglas de la base de datos son la última defensa.
- Crear el modelo en `DRAFT`, añadir los cortes y publicarlo al final. La base de datos rechaza una versión publicada incompleta.
- Enviar los cortes en orden y, para corregir uno enviado, volver a `DRAFT` con un motivo nuevo.

## Límites de esta protección

Estas reglas impiden datos inválidos, pero no a alguien con la clave del dueño de la base de datos, que puede quitar los triggers. Tampoco impiden cambiar un dato válido por otro válido en un borrador. Falta, en el despliegue:

- Que la base de datos no sea accesible desde internet.
- Que la API se conecte con un usuario sin permiso para modificar tablas, distinto del que aplica las migraciones.
