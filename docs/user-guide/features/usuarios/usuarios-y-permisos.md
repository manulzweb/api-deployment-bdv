# Usuarios y permisos

## ¿Para qué sirve?

Crear las cuentas del personal, asignarles un rol y activarlas o desactivarlas.

## ¿Quién puede utilizarla?

Solo el Administrador.

## Antes de comenzar

Tenga el correo y el nombre de la persona. Para un Operador IES, sepa a qué institución pertenece.

## ¿Dónde encuentro esta opción?

Menú **Usuarios y permisos**.

![Listado de usuarios](../../assets/screenshots/usuarios/listado-usuarios.png)

## Paso a paso

### Crear

1. Pulse **Nuevo usuario**.
2. Complete los datos y pulse **Guardar**.

![Nuevo usuario](../../assets/screenshots/usuarios/nuevo-usuario.png)

### Editar

1. Pulse **Editar**, haga los cambios, escriba el **Motivo del cambio** y pulse **Guardar**.

![Editar usuario](../../assets/screenshots/usuarios/editar-usuario.png)

### Desactivar o activar

1. Pulse **Desactivar** (o **Activar**), escriba el **Motivo** y confirme.

![Desactivar usuario](../../assets/screenshots/usuarios/desactivar-usuario.png)

## Campos del formulario

| Campo                      | Descripción                         | Obligatorio                     | Ejemplo               | Restricciones                            |
| -------------------------- | ----------------------------------- | ------------------------------- | --------------------- | ---------------------------------------- |
| Correo                     | Acceso y recuperación de contraseña | Sí                              | persona@example.com   | No se cambia al editar                   |
| Nombre                     | Nombre de la persona                | Sí                              | Ana Pérez             |                                          |
| Rol                        | Permisos de la cuenta               | Sí                              | Operador IES          | Administrador, Supervisor u Operador IES |
| Institución asignada       | Institución del operador            | Solo operador                   | Universidad del Norte |                                          |
| Motivo del cambio / Motivo | Justificación                       | Al editar, activar o desactivar | Cambio de cargo       | Mínimo 5 caracteres                      |

## Resultado esperado

"Usuario creado. {correo} recibirá un enlace para definir su contraseña.", "Usuario actualizado.", "Usuario desactivado. Sus sesiones abiertas se cerraron." o "Usuario activado."

## Ruta feliz

Crear la cuenta; la persona [activa su cuenta](../acceso/activar-cuenta.md) con el enlace del correo.

## Situaciones alternativas

Use los filtros **Rol**, **Estado** e **Institución** o el buscador por nombre o correo.

## Errores frecuentes

| Mensaje                                     | Solución                       |
| ------------------------------------------- | ------------------------------ |
| El motivo debe tener al menos 5 caracteres. | Escriba un motivo más completo |

## Restricciones y advertencias

- Las cuentas de Estudiante no se crean aquí: se crean al [registrar el beneficiario](../beneficiarios/registrar.md).
- No puede desactivarse a sí mismo ni cambiar su propio rol.
- Siempre debe quedar un Administrador activo.
- No se borran usuarios; solo se desactivan.

## Ejemplo práctico

Una persona deja la institución: pulse **Desactivar**, escriba el motivo y sus sesiones se cierran.

## Funcionalidades relacionadas

[Bitácora](../bitacora/bitacora.md)
