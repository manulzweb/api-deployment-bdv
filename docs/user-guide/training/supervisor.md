# Ejercicios de práctica: Supervisor

> Practique solo en el **ambiente de práctica** y con la cuenta que le entregue su capacitador. Use datos ficticios. La aplicación no borra registros: lo que cree quedará guardado.

[Guía del rol](../roles/supervisor/README.md)

## Ejercicios básicos

### Ejercicio 1. Leer el panel de inicio

**Objetivo:** Identificar la situación general.

**Escenario:** Debe preparar un resumen verbal.

**Información de ejemplo**

| Dato   | Valor                        |
| ------ | ---------------------------- |
| Cuenta | La de Supervisor de práctica |

**Pasos**

1. Abra **Inicio**.
2. Anote **Estudiantes activos** y **Estudiantes en riesgo alto**.
3. Pulse el signo de interrogación de un indicador para ver cómo se calcula.
4. Revise **Próximos vencimientos**.

**Resultado esperado:** Puede explicar tres cifras y su significado.

**Criterios de validación**

- [ ] Las cifras anotadas coinciden con la pantalla.

### Ejercicio 2. Encontrar y consultar un beneficiario

**Objetivo:** Usar búsqueda y filtros.

**Escenario:** Le preguntan por becarios de una institución.

**Información de ejemplo**

| Dato               | Valor                 |
| ------------------ | --------------------- |
| Institución        | Universidad del Norte |
| Convocatoria (año) | 2025                  |

**Pasos**

1. Abra **Beneficiarios**.
2. Pulse **Filtros**, elija la institución y el año.
3. Abra una ficha y revise **Datos personales**.
4. Cierre la ficha y pulse **Limpiar filtros**.

**Resultado esperado:** Consulta la ficha sin modificar nada.

**Criterios de validación**

- [ ] No aparecen botones para editar ni cambiar estado.

### Ejercicio 3. Revisar planes e inactivos

**Objetivo:** Consultar listados.

**Escenario:** Seguimiento mensual.

**Información de ejemplo**

| Dato                  | Valor       |
| --------------------- | ----------- |
| Estado del plan       | En revisión |
| Estado del estudiante | Congelado   |

**Pasos**

1. **Plan de condonación** > **Estado**: **En revisión** > **Filtrar**.
2. No abra ningún plan.
3. **Estudiantes** > elija **Congelado** y abra una ficha.

**Resultado esperado:** Obtiene ambos listados.

**Criterios de validación**

- [ ] Sabe cuántos planes hay en revisión.

## Procesos entre roles

### Ejercicio 4. Seguir una solicitud de cierre (Operador IES, Administrador y Supervisor)

**Objetivo:** Verificar el estado de un trámite.

**Escenario:** Una institución pidió el cierre.

**Información de ejemplo**

| Dato    | Valor                         |
| ------- | ----------------------------- |
| Periodo | El que indique el capacitador |

**Pasos**

1. Operador: solicita el cierre.
2. Supervisor: **Periodos académicos** > **Ver** > **Plazos y cierres por IES** y anota el estado.
3. Administrador: rechaza con un motivo.
4. Supervisor: vuelve a abrir el detalle.

**Resultado esperado:** El estado pasa de **Cierre pendiente** a **Abierto**.

**Criterios de validación**

- [ ] El Supervisor no ve botones para decidir.
