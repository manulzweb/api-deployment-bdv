# Ejercicios de práctica: Operador IES

> Practique solo en el **ambiente de práctica** y con la cuenta que le entregue su capacitador. Use datos ficticios. La aplicación no borra registros: lo que cree quedará guardado.

[Guía del rol](../roles/operador-ies/README.md)

## Ejercicios básicos

### Ejercicio 1. Registrar un beneficiario

**Objetivo:** Dar de alta a una persona becaria.

**Escenario:** Llega un nuevo becario a su institución.

**Información de ejemplo**

| Dato                   | Valor                        |
| ---------------------- | ---------------------------- |
| Programa académico     | Uno activo de su institución |
| Nombre completo        | Persona Práctica Uno         |
| Número de documento    | 99000001                     |
| Teléfono               | 3000000001                   |
| Correo electrónico     | practica.uno@example.com     |
| Colegio de procedencia | IED Ejemplo Norte            |
| Semestre actual        | 1                            |
| Fecha de ingreso       | 15/07/2026                   |
| Convocatoria           | 2026                         |

**Pasos**

1. **Beneficiarios** > **Registrar beneficiario**.
2. Elija el programa y complete los datos.
3. Pulse **Registrar beneficiario**.
4. Pulse **Ver ficha**.

**Resultado esperado:** Verá «Persona Práctica Uno quedó registrado».

**Criterios de validación**

- [ ] La ficha muestra estado activo y los datos correctos.

### Ejercicio 2. Corregir datos personales

**Objetivo:** Actualizar la ficha.

**Escenario:** Cambió el teléfono.

**Información de ejemplo**

| Dato      | Valor      |
| --------- | ---------- |
| Documento | 99000001   |
| Teléfono  | 3000000002 |

**Pasos**

1. Busque por documento y abra la ficha.
2. Pulse **Editar datos personales**.
3. Cambie el teléfono y pulse **Guardar cambios**.

**Resultado esperado:** Verá «Datos actualizados».

**Criterios de validación**

- [ ] La ficha muestra el nuevo teléfono.

### Ejercicio 3. Cambiar el estado

**Objetivo:** Registrar un aplazamiento.

**Escenario:** La persona aplaza el semestre. Desde la aplicación no podrá reactivarla: use solo el registro de práctica.

**Información de ejemplo**

| Dato         | Valor                     |
| ------------ | ------------------------- |
| Documento    | 99000001                  |
| Nuevo estado | Aplazado                  |
| Motivo       | Ejercicio de capacitación |

**Pasos**

1. Abra la ficha y pulse **Cambiar estado**.
2. Elija **Aplazado**, la fecha y escriba el motivo.
3. Pulse **Cambiar estado**.
4. Abra **Estudiantes** y búsquela.

**Resultado esperado:** Verá «Estado actualizado a «Aplazado»».

**Criterios de validación**

- [ ] Ya no aparece en **Beneficiarios** y sí en **Estudiantes**.

### Ejercicio 4. Cargar desde Excel

**Objetivo:** Importar dos beneficiarios y corregir errores.

**Escenario:** Recibe una lista.

**Información de ejemplo**

| Dato            | Valor                                                                             |
| --------------- | --------------------------------------------------------------------------------- |
| Archivo         | La plantilla descargada, con dos filas ficticias (documentos 99000002 y 99000003) |
| NIT de la IES   | El de su institución, como texto                                                  |
| ID del programa | Vea el paso 2                                                                     |
| Año de cohorte  | 2026                                                                              |

**Pasos**

1. **Beneficiarios** > **Cargar Excel** > **Descargar plantilla**.
2. Para el **ID del programa**: en **Instituciones**, pulse la cifra «N beneficiarios» del programa y copie lo que aparece después de `programId=` en la dirección del navegador.
3. Deje a propósito un correo mal escrito en una fila y cargue el archivo.
4. Corrija la fila según la tabla **Fila / Columna / Error** y pulse **Reemplazar** para cargarlo de nuevo.
5. Pulse **Importar 2 beneficiarios** e **Importar**.

**Resultado esperado:** Verá «Importación completada».

**Criterios de validación**

- [ ] Los dos aparecen en **Beneficiarios**.

## Procesos entre roles

### Ejercicio 5. Del registro al primer ingreso (Operador IES y Estudiante)

**Objetivo:** Comprobar que el becario accede.

**Escenario:** Requiere que el ambiente envíe correos y un buzón de práctica.

**Información de ejemplo**

| Dato   | Valor                                           |
| ------ | ----------------------------------------------- |
| Correo | El buzón de práctica que indique el capacitador |

**Pasos**

1. Operador: registre una persona con ese correo.
2. Estudiante: abra el enlace y defina su contraseña (48 horas).
3. Estudiante: ingrese y revise **Inicio**.

**Resultado esperado:** La persona becaria ve su propio inicio.

**Criterios de validación**

- [ ] Las cifras de inicio corresponden a una sola persona.

### Ejercicio 6. Solicitar el cierre del periodo (Operador IES y Administrador)

**Objetivo:** Iniciar el trámite de cierre.

**Escenario:** Terminó la carga de información.

**Información de ejemplo**

| Dato              | Valor                                         |
| ----------------- | --------------------------------------------- |
| Periodo           | El periodo abierto que indique el capacitador |
| Motivo (opcional) | Información completa                          |

**Pasos**

1. **Periodos académicos** > **Ver** el periodo abierto.
2. En **Plazos y cierres por IES**, fila de su institución, pulse **Solicitar cierre**.
3. Escriba el motivo y pulse **Solicitar cierre**.
4. Avise al Administrador para que responda.

**Resultado esperado:** Verá «Solicitud enviada».

**Criterios de validación**

- [ ] El estado es **Cierre pendiente**.
