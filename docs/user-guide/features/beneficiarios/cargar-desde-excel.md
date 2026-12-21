# Cargar beneficiarios desde Excel

> **Atención:** la plantilla pide el **ID del programa**, un identificador interno que la aplicación no muestra como dato. No sirve el nombre del programa. Vea cómo obtenerlo en el paso 2.

## ¿Para qué sirve?

Para registrar muchos beneficiarios a la vez, validando antes de guardar.

## ¿Quién puede utilizarla?

Administrador y Operador IES (solo su institución).

## Antes de comenzar

- Los datos de cada estudiante, el NIT de la institución y el ID de cada programa.
- Archivo .xlsx de máximo 2 MB y 1.000 filas.

## ¿Dónde encuentro esta opción?

**Beneficiarios**, botón **Cargar Excel**.

## Paso a paso

1. Pulse **Descargar plantilla**.

![Inicio de la carga](../../assets/screenshots/beneficiarios/cargar-excel-inicio.png)

2. Para hallar el **ID del programa**: abra la institución en **Instituciones**, en la tabla de programas pulse el enlace «N beneficiarios» del programa y copie de la dirección del navegador el texto que sigue a `programId=` (sin incluir lo que venga después de un `&`).
3. Llene una fila por beneficiario. Escriba documento, teléfono, NIT e ID del programa **como texto**. No agregue, quite ni repita columnas.
4. Arrastre el archivo a **Arrastra el archivo aquí o elígelo**. La aplicación lo valida sin guardar.
5. Revise **Filas revisadas**, **Listas para importar** y **Con errores**.

![Validación](../../assets/screenshots/beneficiarios/cargar-excel-validacion.png)

6. Si hay errores, corrija el archivo y pulse **Reemplazar**.

![Filas con errores](../../assets/screenshots/beneficiarios/cargar-excel-filas-con-errores.png)

7. Pulse **Importar N beneficiarios** y luego **Importar**.

![Confirmación](../../assets/screenshots/beneficiarios/cargar-excel-confirmacion.png)

8. Verá **Importación completada**.

![Resultado](../../assets/screenshots/beneficiarios/cargar-excel-resultado.png)

## Campos del formulario

Columnas de la plantilla:

| Campo                  | Descripción           | Obligatorio | Ejemplo                  | Restricciones                         |
| ---------------------- | --------------------- | ----------- | ------------------------ | ------------------------------------- |
| Nombre completo        | Nombre y apellidos    | Sí          | Persona Ficticia Ejemplo | Máximo 150 caracteres                 |
| Número de documento    | Identificación        | Sí          | 99000001                 | Texto; no se repite                   |
| Correo electrónico     | Correo de acceso      | Sí          | persona@example.com      | No se repite                          |
| Teléfono               | Contacto              | Sí          | 3000000000               | Texto; 7 a 15 dígitos                 |
| Colegio de procedencia | Colegio               | Sí          | IED Ejemplo              | Máximo 200 caracteres                 |
| NIT de la IES          | NIT de la institución | Sí          | 890102257-3              | Texto; el Operador IES, solo el suyo  |
| ID del programa        | Identificador interno | Sí          | El copiado en el paso 2  | Texto; debe ser de esa institución    |
| Semestre actual        | Semestre              | Sí          | 1                        | No mayor que la duración del programa |
| Fecha de ingreso       | Entrada al programa   | Sí          | 15/07/2026               | Fecha válida                          |
| Año de cohorte         | Convocatoria          | Sí          | 2026                     | Año de cuatro cifras                  |

La plantilla no incluye **Sexo**.

## Resultado esperado

«N beneficiarios registrados» y, si corresponde, «M filas rechazadas durante la importación». Luego **Cargar otro archivo** o **Ver beneficiarios**.

## Ruta feliz

Descargar, completar, validar sin errores e importar.

## Situaciones alternativas

- Con filas buenas y malas puede importar las buenas; las malas no se guardan.
- Si ninguna es válida verá «No hay filas para importar» y **Reemplazar archivo**.

## Errores frecuentes

| Mensaje                                                                               | Qué hacer                             |
| ------------------------------------------------------------------------------------- | ------------------------------------- |
| «El archivo debe ser un libro de Excel .xlsx. Descarga la plantilla si no la tienes.» | Guarde como .xlsx                     |
| «El archivo está vacío.»                                                              | Elija el archivo correcto             |
| «No se pudo leer el Excel. Revisa el archivo o descarga de nuevo la plantilla.»       | Parta de una plantilla nueva          |
| «The workbook has no data rows.» (en inglés)                                          | La plantilla no tiene filas con datos |
| «Este número de documento ya está registrado.»                                        | Quite la fila                         |
| «Documento repetido en el archivo»                                                    | Deje una sola                         |
| «Este correo electrónico ya está registrado.»                                         | Use otro correo                       |
| «Revisa que el NIT esté escrito como texto y corresponda a una IES disponible.»       | Revise el NIT                         |
| «El programa no pertenece a la institución indicada o no está disponible.»            | Revise el ID del programa             |

Algunos mensajes de validación pueden aparecer en inglés.

![Archivo no válido](../../assets/screenshots/beneficiarios/cargar-excel-archivo-no-valido.png)

## Restricciones y advertencias

Revise los datos antes de confirmar: documento, programa y semestre no se pueden editar después.

## Ejemplo práctico

Una institución carga 30 nuevos becarios: valida, corrige dos documentos repetidos, reemplaza el archivo e importa.

## Funcionalidades relacionadas

[Registrar un beneficiario](registrar.md) · [Flujo de carga](../../workflows/carga-por-excel.md) · [Programas](../instituciones/programas.md)
