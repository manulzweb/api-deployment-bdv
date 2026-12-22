# Ejercicios de práctica: Estudiante

> Practique solo en el **ambiente de práctica** y con la cuenta que le entregue su capacitador. Use datos ficticios. La aplicación no borra registros: lo que cree quedará guardado.

[Guía del rol](../roles/estudiante/README.md)

## Ejercicios básicos

### Ejercicio 1. Ingresar y salir de forma segura

**Objetivo:** Usar su cuenta en un equipo compartido.

**Escenario:** Ingresa desde una sala de cómputo.

**Información de ejemplo**

| Dato   | Valor          |
| ------ | -------------- |
| Cuenta | La de práctica |

**Pasos**

1. En **Iniciar sesión** escriba correo y contraseña.
2. Desmarque **Mantener sesión**.
3. Pulse **Ingresar**.
4. Pulse el icono de salida junto a su nombre (en celular: menú de su cuenta > **Cerrar sesión**).

**Resultado esperado:** Verá «Sesión iniciada» y luego «Sesión cerrada».

**Criterios de validación**

- [ ] El botón Atrás del navegador no vuelve a abrir el panel.

### Ejercicio 2. Consultar planes y calendario

**Objetivo:** Saber en qué va su trámite.

**Escenario:** Quiere conocer el estado de su plan.

**Información de ejemplo**

| Dato | Valor |
| ---- | ----- |
| Año  | 2026  |

**Pasos**

1. **Plan de condonación** > revise su plan. No abra el detalle.
2. **Periodos académicos** > **Ver** el periodo abierto.
3. Revise **Próximos vencimientos** en **Inicio**.

**Resultado esperado:** Sabe el estado de su plan y la próxima fecha.

**Criterios de validación**

- [ ] Puede decir ambos datos.

### Ejercicio 3. Recuperar la contraseña

**Objetivo:** Volver a ingresar si la olvida.

**Escenario:** Requiere que el ambiente envíe correos.

**Información de ejemplo**

| Dato                 | Valor                       |
| -------------------- | --------------------------- |
| Correo institucional | El de su cuenta de práctica |

**Pasos**

1. Pulse **Olvidaste tu contraseña?**.
2. Escriba el correo y pulse **Enviar correo**.
3. Abra el enlace antes de 15 minutos.
4. Complete **Nueva contraseña** y **Confirmar contraseña** y pulse **Cambiar contraseña**.

**Resultado esperado:** Verá «Contraseña actualizada».

**Criterios de validación**

- [ ] Ingresa con la contraseña nueva.

## Procesos entre roles

### Ejercicio 4. Pedir una corrección de datos (Estudiante y Operador IES)

**Objetivo:** Saber a quién acudir.

**Escenario:** Su teléfono está desactualizado y usted no puede cambiarlo.

**Información de ejemplo**

| Dato           | Valor      |
| -------------- | ---------- |
| Teléfono nuevo | 3000000009 |

**Pasos**

1. Estudiante: entregue el dato al operador de su institución por el medio que acuerden.
2. Operador: abra la ficha, **Editar datos personales**, cambie el teléfono y **Guardar cambios**.

**Resultado esperado:** El operador ve «Datos actualizados».

**Criterios de validación**

- [ ] La ficha muestra el teléfono nuevo.
