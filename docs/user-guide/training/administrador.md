# Ejercicios de práctica: Administrador

> Practique solo en el **ambiente de práctica** y con la cuenta que le entregue su capacitador. Use datos ficticios. La aplicación no borra registros: lo que cree quedará guardado.

[Guía del rol](../roles/administrador/README.md)

## Ejercicios básicos

### Ejercicio 1. Crear una institución y un programa

**Objetivo:** Dar de alta una institución.

**Escenario:** La Secretaría incorpora una institución nueva.

**Información de ejemplo**

| Dato                     | Valor                   |
| ------------------------ | ----------------------- |
| Nombre de la institución | Institución de Práctica |
| NIT                      | 900999999-1             |
| Nombre del programa      | Programa de Práctica    |
| Duración en semestres    | 8                       |
| Jornada                  | Diurno                  |

**Pasos**

1. Abra **Instituciones** y pulse **Nueva institución**.
2. Escriba nombre y NIT y pulse **Crear institución**.
3. En la ficha, pulse **Nuevo programa**.
4. Complete los datos y pulse **Crear programa**.

**Resultado esperado:** Verá «Institución creada» y «Programa creado».

**Criterios de validación**

- [ ] La institución está en **Borrador**.
- [ ] El programa aparece **Activo** en la ficha.

### Ejercicio 2. Publicar y asignar un modelo

**Objetivo:** Activar la institución del ejercicio 1.

**Escenario:** Sin un modelo publicado no puede quedar Activa.

**Información de ejemplo**

| Dato                    | Valor                 |
| ----------------------- | --------------------- |
| Forma de empezar        | Cortes ponderados     |
| Nombre                  | Plantilla de Práctica |
| Nota mínima aprobatoria | 3,0                   |

**Pasos**

1. **Plantilla de modelo** > **Crear plantilla** y elija **Cortes ponderados**.
2. Complete los parámetros y avance con **Continuar**. Compruebe que los pesos sumen 100 %.
3. En **Revisa y guarda** pulse **Guardar borrador**.
4. Pulse **Publicar versión** y confirme con **Publicar**.
5. En **Asignar a una institución** elija «Institución de Práctica» y el periodo, y pulse **Asignar modelo**.

**Resultado esperado:** Verá «Versión publicada.» y el modelo queda asignado.

**Criterios de validación**

- [ ] La institución aparece **Activa**.
- [ ] La plantilla publicada es de solo lectura.

### Ejercicio 3. Crear una cuenta, desactivarla y activarla

**Objetivo:** Administrar el acceso del personal.

**Escenario:** Entra un nuevo operador y luego se ausenta.

**Información de ejemplo**

| Dato                 | Valor                         |
| -------------------- | ----------------------------- |
| Correo               | operador.practica@example.com |
| Nombre               | Operador de Práctica          |
| Rol                  | Operador IES                  |
| Institución asignada | Institución de Práctica       |
| Motivo               | Ejercicio de capacitación     |

**Pasos**

1. **Usuarios y permisos** > **Nuevo usuario**.
2. Complete los datos y pulse **Guardar**.
3. Pulse **Desactivar**, escriba el motivo y confirme.
4. Pulse **Activar**, escriba el motivo y confirme.

**Resultado esperado:** Verá «Usuario creado…», «Usuario desactivado. Sus sesiones abiertas se cerraron.» y «Usuario activado.»

**Criterios de validación**

- [ ] La cuenta termina activa.
- [ ] La **Bitácora** muestra los cambios.

### Ejercicio 4. Programar un periodo

**Objetivo:** Crear un periodo futuro.

**Escenario:** Se prepara el calendario.

**Información de ejemplo**

| Dato                       | Valor         |
| -------------------------- | ------------- |
| Código del periodo         | PRACTICA-2029 |
| Fecha de inicio            | 15/01/2029    |
| Fecha de fin               | 15/06/2029    |
| Plazo para registrar notas | 30/06/2029    |

**Pasos**

1. **Periodos académicos** > **Nuevo periodo**.
2. Complete los datos, pulse **Crear periodo** y **Confirmar**.
3. No pulse **Abrir periodo**: no se puede volver a Programado.

**Resultado esperado:** Verá «Periodo creado».

**Criterios de validación**

- [ ] El estado es **Programado**.

## Procesos entre roles

### Ejercicio 5. Alta de un operador y su primer ingreso (Administrador y Operador IES)

**Objetivo:** Comprobar la entrega de acceso.

**Escenario:** La cuenta del ejercicio 3 debe poder ingresar. Requiere que el ambiente envíe correos.

**Información de ejemplo**

| Dato   | Valor                         |
| ------ | ----------------------------- |
| Cuenta | operador.practica@example.com |

**Pasos**

1. Administrador: confirme que la cuenta está activa.
2. Operador: abra el enlace recibido y defina su contraseña.
3. Operador: ingrese y abra **Instituciones**.

**Resultado esperado:** El operador ve directamente su institución.

**Criterios de validación**

- [ ] No ve **Usuarios y permisos** ni **Bitácora**.

### Ejercicio 6. Responder una solicitud de cierre (Operador IES y Administrador)

**Objetivo:** Practicar la devolución de un cierre.

**Escenario:** El operador pide el cierre antes de terminar de revisar.

**Información de ejemplo**

| Dato               | Valor                                         |
| ------------------ | --------------------------------------------- |
| Periodo            | El periodo abierto que indique el capacitador |
| Motivo del rechazo | Falta revisar información                     |

**Pasos**

1. Operador: haga el ejercicio de solicitud de cierre de su [práctica](operador-ies.md).
2. Administrador: **Periodos académicos** > **Ver** > **Plazos y cierres por IES**.
3. Pulse **Rechazar**, escriba el **Motivo** y pulse **Rechazar solicitud**.

**Resultado esperado:** Verá «Solicitud rechazada».

**Criterios de validación**

- [ ] La institución vuelve a **Abierto** y puede solicitar otra vez.
