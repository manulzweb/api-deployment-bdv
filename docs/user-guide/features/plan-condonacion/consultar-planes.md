# Consultar planes de condonación

> **Funciona solo el listado y sus filtros.** Abrir un plan **no funciona actualmente**: aparece "La respuesta del plan de condonación no tiene el formato esperado." y **Reintentar** no lo resuelve.

## ¿Para qué sirve?

Ver qué planes existen, sus fechas, horas y estado.

## ¿Quién puede utilizarla?

Administrador y Supervisor (todos los planes), Operador IES (los de su institución) y Estudiante (el suyo).

## ¿Dónde encuentro esta opción?

Menú **Plan de condonación**.

## Paso a paso

1. Elija el **Año** y, si quiere, **Periodo**, **Estado**, **Universidad**, **Programa** o **Estudiante**.
2. Pulse **Filtrar**. Use **Limpiar** para quitar los filtros.
3. Cambie **Planes por página** (10, 20 o 30) si lo necesita.

![Listado de planes](../../assets/screenshots/plan-condonacion/listado-administrador.png)

## Campos del formulario

| Campo                                              | Descripción       | Obligatorio | Ejemplo     | Restricciones |
| -------------------------------------------------- | ----------------- | ----------- | ----------- | ------------- |
| Año                                                | Año de los planes | Sí          | 2026        | Año válido    |
| Periodo, Estado, Universidad, Programa, Estudiante | Reducen la lista  | No          | En revisión |               |

Estados: Borrador, En revisión, Aprobado, Rechazado, En ejecución, Informe presentado, Cumplido, Parcial, Incumplido.

## Resultado esperado

La tabla muestra los planes que coinciden.

## Errores frecuentes

| Mensaje                                                            | Solución                                   |
| ------------------------------------------------------------------ | ------------------------------------------ |
| No hay planes para mostrar                                         | Cambie el año o quite filtros              |
| La respuesta del plan de condonación no tiene el formato esperado. | Error conocido; avise al equipo de soporte |

## Restricciones y advertencias

Como el detalle no abre, hoy no es posible enviar, aprobar, rechazar, registrar actividades, presentar informes ni evaluar planes desde la pantalla. La universidad puede aparecer como "IES no disponible".

## Funcionalidades relacionadas

[Crear un plan](crear-plan.md)
