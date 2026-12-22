# Registrar un beneficiario

## ¿Para qué sirve?

Para incorporar un estudiante al programa de becas. Para varios a la vez, use la [carga desde Excel](cargar-desde-excel.md).

## ¿Quién puede utilizarla?

Administrador (todas las instituciones) y Operador IES (solo la suya).

## Antes de comenzar

- El programa debe existir y estar activo en la institución.
- Tenga el documento y un correo del estudiante que no estén registrados.

## ¿Dónde encuentro esta opción?

**Beneficiarios**, botón **Registrar beneficiario**. También en **Inicio**, **Accesos rápidos**.

## Paso a paso

1. Elija **Institución (IES)** y **Programa académico**. El Operador IES ya tiene su institución.

![Institución y programa](../../assets/screenshots/beneficiarios/registrar-institucion-programa.png)

2. Al elegir el programa aparecen los demás datos. Complete **Datos personales**.

![Formulario](../../assets/screenshots/beneficiarios/registrar-formulario-vacio.png)

3. Complete **Ingreso al programa** y pulse **Registrar beneficiario**.

![Formulario completo](../../assets/screenshots/beneficiarios/registrar-formulario-completo.png)

4. Verá «{nombre} quedó registrado», con el botón **Ver ficha**.

![Registro exitoso](../../assets/screenshots/beneficiarios/registro-exitoso.png)

## Campos del formulario

| Campo                  | Descripción                              | Obligatorio | Ejemplo                       | Restricciones                                           |
| ---------------------- | ---------------------------------------- | ----------- | ----------------------------- | ------------------------------------------------------- |
| Institución (IES)      | Donde estudia                            | Sí          | Universidad del Norte         | Fija para el Operador IES                               |
| Programa académico     | Carrera                                  | Sí          | Derecho                       | Solo programas activos                                  |
| Nombre completo        | Nombre y apellidos                       | Sí          | Persona Ficticia Ejemplo      | Máximo 150 caracteres                                   |
| Número de documento    | Identificación                           | Sí          | 99000001                      | Máximo 30 caracteres; no se repite                      |
| Teléfono               | Contacto                                 | Sí          | 3000000000                    | Entre 7 y 15 dígitos, sin espacios; puede iniciar con + |
| Sexo                   | Femenino, Masculino, Otro o Sin informar | Sí          | Sin informar (predeterminado) | —                                                       |
| Correo electrónico     | Será su correo de acceso                 | Sí          | persona@example.com           | Correo válido; no se repite                             |
| Colegio de procedencia | Colegio donde estudió                    | Sí          | IED Ejemplo                   | Máximo 200 caracteres                                   |
| Semestre actual        | Semestre que cursa                       | Sí          | 1                             | Desde 1 hasta la duración del programa                  |
| Fecha de ingreso       | Fecha de entrada                         | Sí          | 15/07/2026                    | Fecha válida                                            |
| Convocatoria           | Año de la convocatoria                   | Sí          | 2026                          | Entre 1900 y 9999                                       |

## Resultado esperado

El beneficiario queda **Activo**, se crea su cuenta de Estudiante y se le envía la invitación para [definir la contraseña](../acceso/activar-cuenta.md).

## Ruta feliz

Elegir programa, llenar los datos, registrar y continuar con el siguiente: el formulario conserva la institución, el programa y la convocatoria.

## Situaciones alternativas

Si la institución no tiene programas activos verá «Esta institución no tiene programas activos.» Créelos o actívelos primero ([Programas](../instituciones/programas.md), Administrador).

## Errores frecuentes

| Mensaje                                                        | Qué hacer                                     |
| -------------------------------------------------------------- | --------------------------------------------- |
| «Escribe el nombre completo.» (y similares)                    | Complete el campo señalado                    |
| «Este número de documento ya está registrado.»                 | Busque a la persona antes de crearla otra vez |
| «Este correo electrónico ya está registrado.»                  | Use otro correo                               |
| «Usa entre 7 y 15 dígitos, sin espacios; puede iniciar con +.» | Corrija el teléfono                           |
| «El programa tiene N semestres.»                               | Corrija el semestre                           |

![Errores](../../assets/screenshots/beneficiarios/registrar-errores.png)

![Documento duplicado](../../assets/screenshots/beneficiarios/registrar-documento-duplicado.png)

## Restricciones y advertencias

Revise bien el documento, el programa y el semestre: después no se pueden editar desde la aplicación.

## Ejemplo práctico

Un Operador IES registra una estudiante nueva de Derecho, semestre 1, convocatoria 2026, y le avisa que revise su correo.

## Funcionalidades relacionadas

[Consultar y editar](consultar-y-editar.md) · [Cargar desde Excel](cargar-desde-excel.md)
