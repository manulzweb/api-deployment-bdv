# Programas académicos

## ¿Para qué sirve?

Registrar las carreras de cada institución. Los beneficiarios se vinculan a un programa.

## ¿Quién puede utilizarla?

El Administrador crea, edita, activa y desactiva. El Supervisor y el Operador IES consultan (el Operador solo los de su institución).

## Antes de comenzar

La institución debe existir. Vea [Instituciones](instituciones.md).

## ¿Dónde encuentro esta opción?

**Instituciones**, abra una institución y busque la sección de programas.

![Programas de una institución](../../assets/screenshots/instituciones/detalle-institucion-programas.png)

## Paso a paso

### Crear un programa

1. Pulse **Nuevo programa**.
2. Complete los campos.
3. Pulse **Crear programa**. Aparece «Programa creado».

![Nuevo programa](../../assets/screenshots/instituciones/nuevo-programa.png)

### Editar, desactivar o activar

1. Pulse el nombre del programa para abrir **Detalle del programa**.
2. Para cambiar datos, pulse **Editar programa** y guarde.
3. Para desactivarlo, pulse **Desactivar programa**, escriba el **Motivo (opcional)** y pulse **Desactivar**.
4. Para recuperarlo, pulse **Activar programa** y luego **Activar**.

![Desactivar un programa](../../assets/screenshots/instituciones/desactivar-programa.png)

## Campos del formulario

| Campo                          | Descripción          | Obligatorio | Ejemplo                | Restricciones                     |
| ------------------------------ | -------------------- | ----------- | ---------------------- | --------------------------------- |
| Nombre del programa            | Nombre de la carrera | Sí          | Ingeniería de Sistemas | No se repite con la misma jornada |
| Duración en semestres (1 a 20) | Semestres del plan   | Sí          | 10                     | Número entero de 1 a 20           |
| Jornada                        | Horario o modalidad  | Sí          | Diurno                 | Diurno, Nocturno, Mixto o Virtual |

## Resultado esperado

El programa aparece en la institución. Si está activo, se puede elegir al registrar beneficiarios.

## Ruta feliz

Nuevo programa, completar los tres campos, **Crear programa**.

## Situaciones alternativas

- La columna «Beneficiarios» es un enlace a la lista de beneficiarios de ese programa.
- La [carga por Excel](../beneficiarios/cargar-desde-excel.md) pide el «ID del programa». Puede verlo en la dirección del navegador, después de `programId=`, al pulsar ese enlace.

## Errores frecuentes

| Mensaje                                                            | Qué hacer                                     |
| ------------------------------------------------------------------ | --------------------------------------------- |
| Ingresa un número entero de 1 a 20.                                | Corrija la duración                           |
| Ya existe un programa con este nombre y jornada en la institución. | Use el programa existente o cambie la jornada |

## Restricciones y advertencias

- Al desactivar un programa, los beneficiarios y sus notas se conservan.

## Ejemplo práctico

Una universidad abre una jornada nocturna: cree un programa con el mismo nombre y jornada «Nocturno».

## Funcionalidades relacionadas

- [Instituciones](instituciones.md)
- [Registrar beneficiarios](../beneficiarios/registrar.md)
