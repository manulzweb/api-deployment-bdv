# Periodos académicos

## ¿Para qué sirve?

Organiza el calendario: fechas de cada periodo, plazo para registrar notas, ventanas de autorreporte y cierres por institución (IES).

## ¿Quién puede utilizarla?

| Rol                    | Qué puede hacer                                                                    |
| ---------------------- | ---------------------------------------------------------------------------------- |
| Administrador          | Crear, editar, abrir, cerrar, reabrir, ampliar plazos y aprobar o rechazar cierres |
| Operador IES           | Consultar y solicitar el cierre de su institución                                  |
| Supervisor, Estudiante | Solo consultar                                                                     |

## Antes de comenzar

Para crear un periodo tenga el código (por ejemplo, 2027-2), las fechas de inicio y fin y el plazo de notas.

## ¿Dónde encuentro esta opción?

Menú **Periodos académicos**.

## Paso a paso

### Crear un periodo (Administrador)

1. Pulse **Nuevo periodo**.
2. Complete los campos. Si hay autorreportes, pulse **Agregar autorreporte**.
3. Pulse **Crear periodo** y luego **Confirmar**.

![Formulario Nuevo periodo](../../assets/screenshots/periodos/nuevo-periodo.png)

### Consultar, abrir o cerrar

1. Pulse **Ver** en la fila del periodo.
2. Según el estado, use **Abrir periodo**, **Editar periodo** o **Cerrar periodo** (el motivo es opcional).

![Detalle de un periodo abierto](../../assets/screenshots/periodos/detalle-periodo-abierto.png)

Un periodo cerrado se puede recuperar con **Reabrir periodo**, indicando motivo y un nuevo plazo de notas futuro.

### Solicitar el cierre de su institución (Operador IES)

1. En un periodo **Abierto**, entre a **Plazos y cierres por IES**.
2. En la fila **Mi institución**, pulse **Solicitar cierre** y confirme (motivo opcional).
3. Verá "Solicitud enviada" y el estado **Cierre pendiente**.

![Solicitar cierre](../../assets/screenshots/periodos/solicitar-cierre.png)

### Atender cierres y plazos (Administrador)

- En **Pendientes** pulse **Aprobar** o **Rechazar** (al rechazar, el motivo es obligatorio).
- En **Plazos y cierres por IES** pulse **Ampliar plazo**, escriba la nueva fecha y el motivo.

![Ampliar plazo (con los avisos que aparecen si faltan datos obligatorios)](../../assets/screenshots/periodos/ampliar-plazo.png)

## Campos del formulario

| Campo                      | Descripción             | Obligatorio | Ejemplo    | Restricciones                                                              |
| -------------------------- | ----------------------- | ----------- | ---------- | -------------------------------------------------------------------------- |
| Código del periodo         | Nombre corto            | Sí          | 2027-2     | No se puede repetir                                                        |
| Fecha de inicio            | Comienzo                | Sí          | 15/07/2027 |                                                                            |
| Fecha de fin               | Final                   | Sí          | 15/12/2027 | Posterior al inicio                                                        |
| Plazo para registrar notas | Fecha límite            | Sí          | 22/12/2027 | Posterior al fin del periodo                                               |
| Agregar autorreporte       | Ventana de autorreporte | No          | Septiembre | Dentro del periodo, en marzo, junio, septiembre o diciembre, sin solaparse |

## Resultado esperado

"Periodo creado", en estado **Programado**.

## Ruta feliz

Crear, abrir, registrar la información, atender los cierres y cerrar el periodo.

## Situaciones alternativas

Si se rechaza una solicitud de cierre, la institución vuelve a **Abierto** y puede solicitarlo de nuevo.

## Errores frecuentes

| Mensaje                                                 | Solución                  |
| ------------------------------------------------------- | ------------------------- |
| La fecha de fin debe ser posterior a la fecha de inicio | Corrija las fechas        |
| El plazo debe ser posterior al fin del periodo          | Elija una fecha posterior |
| Revisa si el código ya está registrado.                 | Use otro código           |

## Restricciones y advertencias

- Un periodo abierto no vuelve a **Programado**.
- En un periodo cerrado solo se puede editar el código.
- El cierre aprobado de una institución no se puede deshacer, ni siquiera reabriendo el periodo.
- No se puede ampliar el plazo si el periodo o la institución ya cerraron.

## Ejemplo práctico

Una institución necesita más días para las notas: el Administrador usa **Ampliar plazo** solo para ella. Las demás mantienen la fecha general.

## Funcionalidades relacionadas

[Consultar planes](../plan-condonacion/consultar-planes.md) · [Bitácora](../bitacora/bitacora.md)
