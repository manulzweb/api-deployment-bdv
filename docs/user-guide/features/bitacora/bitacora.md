# Bitácora

## ¿Para qué sirve?

Saber quién hizo qué, cuándo y sobre qué registro.

## ¿Quién puede utilizarla?

Solo el Administrador.

## ¿Dónde encuentro esta opción?

Menú **Bitácora**.

## Paso a paso

1. Revise las columnas **Fecha y hora**, **Entidad afectada**, **Tipo de entidad**, **Acción**, **Autor** y **Rol**.
2. Escriba en **Buscar por entidad** o abra **Filtros** para reducir la lista.
3. Cambie **Filas** (10, 20, 50 o 100) si lo necesita.
4. Pulse **Ver** para abrir el **Detalle del registro**.

![Listado de la bitácora](../../assets/screenshots/bitacora/listado-bitacora.png)

![Detalle del registro](../../assets/screenshots/bitacora/detalle-del-registro.png)

## Campos del formulario

| Campo                                            | Descripción                     | Obligatorio | Ejemplo    | Restricciones  |
| ------------------------------------------------ | ------------------------------- | ----------- | ---------- | -------------- |
| Acción, Institución, Entidad                     | Filtros por tipo                | No          | Creación   |                |
| Identificador de entidad, usuario o beneficiario | Filtro por un registro concreto | No          |            |                |
| Desde / Hasta                                    | Rango de fechas                 | No          | 01/12/2026 | Fechas válidas |

## Resultado esperado

El detalle muestra los cambios realizados, el autor, el **Motivo** (si se registró) y la **Fecha y hora**.

## Errores frecuentes

| Mensaje                                            | Solución                   |
| -------------------------------------------------- | -------------------------- |
| No hay registros para mostrar                      | Quite o cambie los filtros |
| Ninguna entidad afectada coincide con la búsqueda. | Pulse **Limpiar búsqueda** |

## Restricciones y advertencias

Es solo de consulta: no se editan ni borran registros y no se puede exportar. La búsqueda revisa los 2.000 registros más recientes.

## Ejemplo práctico

Para saber quién creó un periodo, busque su código y pulse **Ver**.

## Funcionalidades relacionadas

[Usuarios y permisos](../usuarios/usuarios-y-permisos.md) · [Periodos académicos](../periodos/periodos-academicos.md)
