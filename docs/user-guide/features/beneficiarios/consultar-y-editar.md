# Consultar y editar beneficiarios

## ¿Para qué sirve?

Para buscar becarios activos, ver su ficha y actualizar sus datos personales.

## ¿Quién puede utilizarla?

Consultar: Administrador, Supervisor y Operador IES (solo su institución). Editar: Administrador y Operador IES.

## Antes de comenzar

Tenga a mano el nombre o documento.

## ¿Dónde encuentro esta opción?

Menú lateral, **Beneficiarios**.

## Paso a paso

### Buscar y filtrar

1. Escriba en **Nombre o documento**.

![Listado](../../assets/screenshots/beneficiarios/listado-beneficiarios.png)

2. Pulse **Filtros** (abajo a la derecha) para elegir **Institución (IES)** (no aparece al Operador IES), **Programa académico** y **Convocatoria (año)**. Pulse **Ver N resultados**.

![Filtros](../../assets/screenshots/beneficiarios/filtros.png)

3. Pulse un encabezado para ordenar. La lista muestra 20 por página, con **Anterior** y **Siguiente**.

![Paginación](../../assets/screenshots/beneficiarios/paginacion.png)

### Ver la ficha

4. Pulse el nombre. La **Ficha del estudiante** muestra **Nivel de riesgo por dimensión**, **Datos personales**, **Información académica** y **Registro**.

![Ficha](../../assets/screenshots/beneficiarios/ficha-resumen.png)

![Datos de la ficha](../../assets/screenshots/beneficiarios/ficha-datos.png)

### Editar

5. Pulse **Editar datos personales**, cambie lo necesario y pulse **Guardar cambios**.

![Editar](../../assets/screenshots/beneficiarios/editar-datos.png)

6. Verá «Datos actualizados».

![Datos actualizados](../../assets/screenshots/beneficiarios/datos-actualizados.png)

## Campos del formulario

| Campo                  | Descripción                             | Obligatorio | Ejemplo                  | Restricciones                       |
| ---------------------- | --------------------------------------- | ----------- | ------------------------ | ----------------------------------- |
| Nombre completo        | Nombre y apellidos                      | Sí          | Persona Ficticia Ejemplo | Máximo 150 caracteres               |
| Correo electrónico     | Correo de contacto y de acceso          | Sí          | persona@example.com      | Válido; no se repite                |
| Teléfono               | Contacto                                | Sí          | 3000000000               | 7 a 15 dígitos; puede iniciar con + |
| Sexo                   | Femenino, Masculino, Otro, Sin informar | Sí          | Femenino                 | —                                   |
| Colegio de procedencia | Colegio                                 | Sí          | IED Ejemplo              | Máximo 200 caracteres               |
| Fecha de ingreso       | Entrada al programa                     | Sí          | 15/07/2026               | Fecha válida                        |

## Resultado esperado

La ficha muestra los datos nuevos.

## Ruta feliz

Buscar por documento, abrir la ficha, editar el teléfono y guardar.

## Situaciones alternativas

- «Sin coincidencias»: pulse **Limpiar filtros**.

![Sin coincidencias](../../assets/screenshots/beneficiarios/listado-sin-coincidencias.png)

- El Supervisor solo consulta:

![Ficha de consulta](../../assets/screenshots/beneficiarios/ficha-supervisor-solo-consulta.png)

- «Sin información» en el riesgo significa que no hay evaluación que mostrar.

## Errores frecuentes

| Mensaje                                                    | Qué hacer         |
| ---------------------------------------------------------- | ----------------- |
| «Escribe un correo válido, por ejemplo nombre@correo.com.» | Corrija el correo |
| «Este correo electrónico ya está registrado.»              | Use otro          |
| «No se pudieron guardar los cambios.»                      | Intente de nuevo  |

![Errores al editar](../../assets/screenshots/beneficiarios/editar-datos-errores.png)

## Restricciones y advertencias

- El documento, la institución, el programa y el semestre no se pueden editar.
- Cambiar el correo cambia el correo de ingreso del estudiante y cierra sus sesiones.
- **Guardar cambios** solo se activa si modificó algo.

## Ejemplo práctico

Un becario cambia de número: el Operador IES abre su ficha, actualiza **Teléfono** y guarda.

## Funcionalidades relacionadas

[Cambiar estado](cambiar-estado.md) · [Consultar estudiantes](../estudiantes/consultar-estudiantes.md) · [Buscador](../inicio/buscador-y-notificaciones.md)
