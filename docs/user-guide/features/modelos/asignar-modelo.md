# Asignar un modelo a una institución

## ¿Para qué sirve?

Indicar qué modelo de calificación rige en una institución o en un programa, y desde qué periodo.

## ¿Quién puede utilizarla?

El Administrador. El Operador IES solo si la Secretaría le delegó esa configuración; sin delegación ve los botones, pero el sistema no le permite asignar.

## Antes de comenzar

- Debe existir una versión [publicada](plantillas-de-calificacion.md).
- Debe existir el periodo desde el que regirá.

## ¿Dónde encuentro esta opción?

- En la ficha de la institución, **Modelo de calificación**, botón **Nueva asignación** o **Asignar modelo**.
- En la plantilla publicada, botón **Asignar a una institución**.

![Modelo de la institución](../../assets/screenshots/modelos/modelo-de-la-institucion.png)

## Paso a paso

1. Pulse **Nueva asignación**.
2. Elija la **Versión publicada** y **Rige desde el periodo**.

   ![Nueva asignación](../../assets/screenshots/modelos/nueva-asignacion.png)

3. Pulse **Asignar modelo**.
4. En «Asignar este modelo?» pulse **Asignar**. Aparece «Modelo asignado.»

Desde la plantilla, elija además la **Institución** y en **Aplica a** «Toda la institución» o «Un programa».

## Campos del formulario

| Campo                         | Descripción                      | Obligatorio | Ejemplo                | Restricciones                                                          |
| ----------------------------- | -------------------------------- | ----------- | ---------------------- | ---------------------------------------------------------------------- |
| Versión publicada (o Versión) | Modelo que se aplicará           | Sí          | Tres cortes, versión 1 | Solo publicadas                                                        |
| Institución                   | Universidad (desde la plantilla) | Sí          | Universidad de Ejemplo |                                                                        |
| Aplica a                      | Alcance                          | Sí          | Toda la institución    | O un programa                                                          |
| Rige desde el periodo         | Inicio de vigencia               | Sí          | 2027-1                 | No puede ser un periodo cerrado; posterior al de la asignación vigente |
| Motivo (opcional)             | Explicación del cambio           | No          | Cambio de reglamento   |                                                                        |

## Resultado esperado

La asignación queda «Vigente» y la anterior pasa a «Cerrada». Una institución en «Borrador» pasa a «Activa».

## Ruta feliz

Elegir versión y periodo, **Asignar modelo**, **Asignar**.

## Situaciones alternativas

- En el asistente de plantillas puede pulsar **Asignar después**.

## Errores frecuentes

| Mensaje                     | Qué hacer              |
| --------------------------- | ---------------------- |
| Elige la versión publicada. | Seleccione una versión |

## Restricciones y advertencias

- Revise el periodo antes de confirmar.
- **No funciona actualmente** para el Estudiante: la consulta del modelo de su institución muestra «IES no disponible» o «Not Found».

## Ejemplo práctico

Una universidad adopta tres cortes desde 2027-1: asigne esa versión a «Toda la institución» con ese periodo.

## Funcionalidades relacionadas

- [Plantillas](plantillas-de-calificacion.md)
- [Instituciones](../instituciones/instituciones.md)
