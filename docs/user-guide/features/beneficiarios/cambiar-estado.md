# Cambiar el estado de un beneficiario

## ¿Para qué sirve?

Para registrar que un becario deja de estar activo: aplazado, congelado, condonado o retirado.

## ¿Quién puede utilizarla?

Administrador y Operador IES (solo su institución).

## Antes de comenzar

Confirme la decisión: **desde la aplicación no se puede reactivar** al beneficiario.

## ¿Dónde encuentro esta opción?

**Beneficiarios**, abra la ficha, **Cambiar estado**.

## Paso a paso

1. Abra la ficha y pulse **Cambiar estado**.
2. Elija el **Nuevo estado**.
3. Revise la **Fecha efectiva** y escriba el **Motivo**.
4. Pulse **Cambiar estado**.

![Cambiar estado](../../assets/screenshots/beneficiarios/cambiar-estado.png)

5. Si eligió **Condonado** o **Retirado**, pulse **Confirmar cambio**. **Aplazado** y **Congelado** se guardan sin pedir confirmación.

![Confirmación](../../assets/screenshots/beneficiarios/cambiar-estado-confirmacion.png)

## Campos del formulario

| Campo          | Descripción                               | Obligatorio | Ejemplo                         | Restricciones                        |
| -------------- | ----------------------------------------- | ----------- | ------------------------------- | ------------------------------------ |
| Nuevo estado   | Aplazado, Congelado, Condonado o Retirado | Sí          | Congelado                       | Condonado y Retirado son definitivos |
| Fecha efectiva | Desde cuándo aplica                       | Sí          | 21/12/2026                      | Viene con la fecha de hoy            |
| Motivo         | Por qué cambia; queda en el historial     | Sí          | Suspensión temporal de estudios | Máximo 500 caracteres                |

## Resultado esperado

«Estado actualizado a «…»». La persona sale de **Beneficiarios** y queda en [Estudiantes](../estudiantes/consultar-estudiantes.md).

![Estado actualizado](../../assets/screenshots/beneficiarios/estado-actualizado.png)

## Ruta feliz

Elegir el estado, escribir el motivo y guardar.

## Situaciones alternativas

Si se equivocó, pulse **Cancelar** antes de guardar. Después de guardar no hay acción en pantalla para revertirlo.

## Errores frecuentes

| Mensaje                         | Qué hacer                             |
| ------------------------------- | ------------------------------------- |
| «Elige el nuevo estado.»        | Seleccione uno                        |
| «Escribe el motivo del cambio.» | Complete **Motivo**                   |
| «No se pudo cambiar el estado.» | Actualice la ficha e intente de nuevo |

![Errores](../../assets/screenshots/beneficiarios/cambiar-estado-errores.png)

## Restricciones y advertencias

- **No existe reactivación desde la aplicación**, ni siquiera para Aplazado o Congelado.
- La etiqueta «Retirado» también se muestra a quien perdió el beneficio.
- No se borra ningún dato: el cambio queda registrado.

## Ejemplo práctico

Una becaria suspende un semestre: el Operador IES elige **Congelado**, escribe el motivo y guarda.

## Funcionalidades relacionadas

[Consultar y editar](consultar-y-editar.md) · [Flujo de cambio de estado](../../workflows/cambio-de-estado.md)
