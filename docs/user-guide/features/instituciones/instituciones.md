# Instituciones

## ¿Para qué sirve?

Registrar las universidades del programa, consultar sus datos y controlar su estado (Borrador, Activa o Inactiva).

## ¿Quién puede utilizarla?

| Rol           | Qué puede hacer                                           |
| ------------- | --------------------------------------------------------- |
| Administrador | Consultar, crear, editar y cambiar el estado              |
| Supervisor    | Solo consultar                                            |
| Operador IES  | Consultar únicamente su institución                       |
| Estudiante    | Ve la opción en el menú, pero **no funciona actualmente** |

## Antes de comenzar

- Tenga a mano el nombre y el NIT de la institución.
- Para activarla necesita un modelo de calificación publicado y asignado. Vea [Asignar un modelo](../modelos/asignar-modelo.md).

## ¿Dónde encuentro esta opción?

Menú lateral, opción **Instituciones**. El Operador IES entra directamente a su institución.

![Listado de instituciones](../../assets/screenshots/instituciones/listado-instituciones.png)

## Paso a paso

### Crear una institución

1. Pulse **Nueva institución**.
2. Escriba los datos. El contacto es opcional.
3. Pulse **Crear institución**. Aparece «Institución creada» y se abre su ficha en estado «Borrador».

![Formulario de nueva institución](../../assets/screenshots/instituciones/nueva-institucion-completa.png)
![Institución recién creada](../../assets/screenshots/instituciones/institucion-creada.png)

### Editar los datos

En la ficha pulse **Editar institución**, haga los cambios y pulse **Guardar cambios**.

![Editar institución](../../assets/screenshots/instituciones/editar-institucion.png)

### Cambiar el estado

1. En la ficha pulse **Cambiar estado**.
2. Elija el **Nuevo estado** y, si quiere, escriba el **Motivo (opcional)**.
3. Pulse **Confirmar cambio**.

![Cambiar estado](../../assets/screenshots/instituciones/cambiar-estado-institucion.png)

## Campos del formulario

| Campo                    | Descripción               | Obligatorio | Ejemplo                 | Restricciones                                                                      |
| ------------------------ | ------------------------- | ----------- | ----------------------- | ---------------------------------------------------------------------------------- |
| Nombre de la institución | Nombre de la universidad  | Sí          | Universidad de Ejemplo  |                                                                                    |
| NIT                      | Identificación tributaria | Sí          | 900123456-7             | Empieza con letra o número; admite letras, números, puntos y guiones; no se repite |
| Persona de contacto      | Nombre del contacto       | No          | Ana Pérez               |                                                                                    |
| Correo electrónico       | Correo de contacto        | No          | contacto@ejemplo.edu.co | Correo válido                                                                      |
| Teléfono                 | Teléfono de contacto      | No          | 6015550000              |                                                                                    |
| Dirección                | Dirección física          | No          | Calle 1 # 2-3           |                                                                                    |
| Sitio web                | Página de la institución  | No          | https://ejemplo.edu.co  | Debe empezar con http:// o https://                                                |

## Resultado esperado

La institución aparece en el listado con su estado actual.

## Ruta feliz

Crear la institución, agregar sus [programas](programas.md) y asignarle un modelo publicado. La primera asignación la deja «Activa».

## Situaciones alternativas

- Puede crear la institución y asignar el modelo más tarde; mientras tanto sigue en «Borrador».

## Errores frecuentes

| Mensaje                                                                                     | Qué hacer                 |
| ------------------------------------------------------------------------------------------- | ------------------------- |
| El nombre de la institución es obligatorio                                                  | Escriba el nombre         |
| El NIT debe empezar con una letra o número y solo admite letras, números, puntos y guiones. | Quite espacios y símbolos |
| Ingresa un correo válido                                                                    | Revise el correo          |
| Ingresa una URL válida, con http:// o https://                                              | Complete la dirección web |
| Hay un conflicto con el registro actual. Revisa los datos antes de volver a guardar.        | El NIT ya está registrado |
| Para activar la institución debe tener un modelo de calificación publicado.                 | Asigne primero un modelo  |

## Restricciones y advertencias

- El cambio de estado se puede revertir.

## Ejemplo práctico

La Secretaría incorpora una universidad: la crea, registra sus programas y le asigna el modelo por cortes.

## Funcionalidades relacionadas

- [Programas académicos](programas.md)
- [Asignar un modelo](../modelos/asignar-modelo.md)
