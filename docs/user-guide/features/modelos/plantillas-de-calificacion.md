# Plantillas de modelo de calificación

## ¿Para qué sirve?

Definir cómo se califica: escala, cortes, pesos y reglas de promoción y riesgo.

## ¿Quién puede utilizarla?

El Administrador crea y publica. Los demás roles consultan. El Operador IES ve el botón **Crear plantilla**, pero solo el Administrador puede publicar plantillas.

## Antes de comenzar

Tenga definidos la escala, la nota mínima aprobatoria y el peso de cada corte.

## ¿Dónde encuentro esta opción?

Menú lateral, **Plantilla de modelo**.

![Listado de plantillas](../../assets/screenshots/modelos/listado-plantillas.png)

## Paso a paso

1. Pulse **Crear plantilla**.
2. En «Cómo quieres empezar?» elija: **Cortes ponderados**, **Cortes acumulativos**, **Porcentaje de avance**, **Nota final única**, **Promedio de notas** o **Empezar desde cero**.

   ![Inicio del asistente](../../assets/screenshots/modelos/crear-plantilla-inicio.png)

3. Complete los **Parámetros académicos** y pulse **Continuar** (**Atrás** regresa).

   ![Parámetros](../../assets/screenshots/modelos/crear-plantilla-parametros-completos.png)

4. En **Notas, componentes y pesos** ajuste los cortes con **Agregar corte**, su **Peso** y si es **Obligatorio**.

   ![Notas y pesos](../../assets/screenshots/modelos/crear-plantilla-notas-y-pesos.png)

5. En **Reglas de promoción y de riesgo** use **Agregar regla** si la necesita.

   ![Reglas](../../assets/screenshots/modelos/crear-plantilla-reglas.png)

6. Pruebe notas en el **Simulador de calificaciones**. El resultado es estimado, no oficial.

   ![Simulador](../../assets/screenshots/modelos/crear-plantilla-simulador.png)

7. En **Revisa y guarda** pulse **Guardar borrador**. Aparece «Borrador guardado como versión 1.»
8. Pulse **Publicar versión** y confirme con **Publicar** (o elija **Publicar después**).

   ![Confirmar publicación](../../assets/screenshots/modelos/publicar-confirmacion.png)

9. Asigne el modelo ahora o pulse **Asignar después**. Vea [Asignar un modelo](asignar-modelo.md).

## Campos del formulario

| Campo                   | Descripción                | Obligatorio | Ejemplo             | Restricciones                          |
| ----------------------- | -------------------------- | ----------- | ------------------- | -------------------------------------- |
| Código                  | Identificador corto        | Sí          | CORTES-3            | Se genera a partir del nombre          |
| Nombre                  | Nombre de la plantilla     | Sí          | Tres cortes         |                                        |
| Tipo de modelo          | Forma de calificar         | Sí          | Por cortes          | Por cortes o Nota única                |
| Mínimo / Máximo         | Escala de notas            | Sí          | 0 / 5               |                                        |
| Decimales               | Precisión de la nota       | Sí          | 1                   |                                        |
| Periodicidad            | Frecuencia de evaluación   | Sí          | Semestral           |                                        |
| Nota mínima aprobatoria | Nota para aprobar          | Sí          | 3,0                 | Dentro de la escala                    |
| Cortes sin nota         | Cómo tratar un corte vacío | Sí          | Excluir del cálculo | Excluir del cálculo o Contar como cero |

## Resultado esperado

La versión queda publicada y disponible para asignarse.

## Ruta feliz

Elegir un punto de partida, completar los pasos, guardar el borrador y publicar.

## Situaciones alternativas

- Un borrador se puede retomar con **Editar borrador**.
- Puede avanzar con pesos que no sumen 100 %, pero no publicar.

## Errores frecuentes

| Mensaje            | Qué hacer          |
| ------------------ | ------------------ |
| Escribe un código. | Complete el código |
| Escribe un nombre. | Complete el nombre |

## Restricciones y advertencias

- Las versiones publicadas son de solo lectura.
- **No funciona actualmente:** no hay un botón para crear una versión nueva de un modelo ya publicado.

## Ejemplo práctico

Tres cortes con pesos 30, 30 y 40 (suman 100) y nota aprobatoria 3,0.

## Funcionalidades relacionadas

- [Asignar un modelo](asignar-modelo.md)
- [Periodos académicos](../periodos/periodos-academicos.md)
