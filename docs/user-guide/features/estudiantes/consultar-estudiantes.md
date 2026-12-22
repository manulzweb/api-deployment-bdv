# Consultar estudiantes (no activos)

> **Para el rol Estudiante no funciona actualmente:** la opción aparece en el menú, pero muestra «Forbidden».

## ¿Para qué sirve?

Para consultar a quienes ya no están activos: **Aplazado**, **Congelado**, **Retirado** o **Condonado**.

## ¿Quién puede utilizarla?

Administrador, Supervisor y Operador IES (solo su institución). Es de solo consulta.

## Antes de comenzar

Los becarios activos no están aquí sino en [Beneficiarios](../beneficiarios/consultar-y-editar.md).

## ¿Dónde encuentro esta opción?

Menú lateral, **Estudiantes**.

## Paso a paso

1. Busque en **Nombre o documento**.

![Listado](../../assets/screenshots/estudiantes/listado-estudiantes.png)

2. Elija un estado en **Todos los estados**.

![Filtro por estado](../../assets/screenshots/estudiantes/filtro-por-estado.png)

3. Con **Filtros** acote por **Institución (IES)** (no aparece al Operador IES), **Programa académico** o **Convocatoria (año)**.
4. Pulse un nombre para abrir la ficha.

![Ficha de consulta](../../assets/screenshots/estudiantes/ficha-solo-consulta.png)

## Campos del formulario

| Campo              | Descripción       | Obligatorio | Ejemplo   | Restricciones         |
| ------------------ | ----------------- | ----------- | --------- | --------------------- |
| Nombre o documento | Búsqueda          | No          | 99000001  | Hasta 150 caracteres  |
| Todos los estados  | Filtro por estado | No          | Congelado | —                     |
| Convocatoria (año) | Filtro            | No          | 2025      | Año entre 1900 y 9999 |

## Resultado esperado

Ve la lista y la ficha sin botones de edición ni de cambio de estado.

## Ruta feliz

Filtrar por estado, abrir la ficha, consultar y cerrar la ficha con la **X**.

## Situaciones alternativas

«Sin coincidencias»: pulse **Limpiar filtros**.

## Errores frecuentes

| Mensaje                      | Qué hacer                                  |
| ---------------------------- | ------------------------------------------ |
| «Forbidden» (rol Estudiante) | La pantalla no está disponible para su rol |

![Estudiante sin acceso](../../assets/screenshots/estudiantes/estudiante-acceso-denegado.png)

## Restricciones y advertencias

- No se puede reactivar a nadie desde la aplicación.
- «Retirado» y «Condonado» pueden agrupar situaciones distintas; el filtro por estado podría no incluir todas las fichas que muestran esa etiqueta.

## Ejemplo práctico

El Supervisor filtra por **Aplazado** y revisa la fecha de ingreso de cada ficha.

## Funcionalidades relacionadas

[Cambiar estado](../beneficiarios/cambiar-estado.md) · [Glosario](../../glossary.md)
