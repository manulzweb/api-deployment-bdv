# Registro y actualización de beneficiarios

**Quién inicia:** Administrador u Operador IES, en **Beneficiarios**.

## Registrar

1. Pulse **Registrar beneficiario**.
2. Elija institución y programa (solo aparecen programas activos).
3. Complete nombre completo, número de documento, teléfono, sexo, correo electrónico, colegio de procedencia, semestre actual, fecha de ingreso y convocatoria. El semestre no puede superar la duración del programa.
4. Guarde. Verá «{nombre} quedó registrado». Se crea la cuenta del becario y se le envía la invitación para definir su contraseña.

El documento y el correo no se pueden repetir.

## Editar datos personales

En la ficha, pulse **Editar datos personales**. Puede cambiar nombre, correo, teléfono, sexo, colegio y fecha de ingreso. El documento, la institución, el programa y el semestre no se pueden editar.

El becario queda en estado **Activo**. Para otros estados vea [cambio de estado](cambio-de-estado.md).

```mermaid
flowchart LR
  subgraph Personal[Administrador u Operador IES]
    A[Registrar beneficiario]
    E[Editar datos personales]
  end
  subgraph Aplicación
    V{¿Datos válidos?}
    OK[Activo y cuenta creada]
  end
  subgraph Becario
    I[Recibe invitación] --> P[Define su contraseña]
  end
  A --> V
  V -- No --> A
  V -- Sí --> OK --> I
  OK --> E
```
