# Roles y permisos

Cada cuenta tiene un solo rol. El rol define las opciones del menú y las acciones disponibles.

## Los cuatro roles

| Rol               | Quién es                                                         | Qué información ve                                    |
| ----------------- | ---------------------------------------------------------------- | ----------------------------------------------------- |
| **Administrador** | Personal de la Secretaría que configura y administra el programa | Todas las instituciones                               |
| **Supervisor**    | Personal de la Secretaría que supervisa                          | Todas las instituciones, principalmente para consulta |
| **Operador IES**  | Funcionario de una institución                                   | Solo su institución                                   |
| **Estudiante**    | Becario                                                          | Solo su propia información                            |

Las cuentas de Administrador, Supervisor y Operador IES las crea un Administrador. La cuenta de Estudiante se crea al registrar al becario.

### Administrador

Administra instituciones, programas, plantillas, periodos, becarios y cuentas; decide los cierres por institución y consulta la Bitácora.
No puede cambiar su propio rol ni desactivar su propia cuenta. Siempre debe quedar al menos un Administrador activo.

![Casos de uso del Administrador](diagrams/use-cases/administrador.svg)

### Supervisor

Consulta la información de todo el programa. No crea ni modifica registros desde la aplicación. La aprobación de planes de condonación le corresponde, pero no funciona actualmente.

![Casos de uso del Supervisor](diagrams/use-cases/supervisor.svg)

### Operador IES

Registra y actualiza los becarios de su institución y solicita el cierre del periodo.

![Casos de uso del Operador IES](diagrams/use-cases/operador-ies.svg)

### Estudiante

Consulta su inicio, la lista de sus planes de condonación, los periodos académicos y las plantillas de calificación.

![Casos de uso del Estudiante](diagrams/use-cases/estudiante.svg)

## Matriz de funciones por rol

**A** = Administrador, **S** = Supervisor, **O** = Operador IES (solo su institución), **E** = Estudiante (solo lo propio), **—** = nadie desde la aplicación, **NF** = No funciona actualmente.

| Funcionalidad                            | Consultar | Crear         | Modificar             | Eliminar o dar de baja    | Aprobar                    | Rechazar |
| ---------------------------------------- | --------- | ------------- | --------------------- | ------------------------- | -------------------------- | -------- |
| Inicio (indicadores)                     | A S O E   | —             | —                     | —                         | —                          | —        |
| Beneficiarios (activos)                  | A S O     | A O           | A O                   | A O (cambio de estado)    | —                          | —        |
| Carga por Excel                          | A O       | A O           | —                     | —                         | —                          | —        |
| Estudiantes (no activos)                 | A S O     | —             | —                     | —                         | —                          | —        |
| Seguimiento individual                   | —         | NF            | —                     | —                         | —                          | —        |
| Planes de condonación: listado           | A S O E   | —             | —                     | —                         | —                          | —        |
| Planes de condonación: detalle y trámite | NF        | NF            | NF                    | —                         | NF                         | NF       |
| Instituciones                            | A S O     | A             | A                     | A (estado «Inactiva»)     | —                          | —        |
| Programas                                | A S O     | A             | A                     | A («Desactivar programa») | —                          | —        |
| Plantillas de modelo                     | A S O E   | A             | A (antes de publicar) | —                         | A (publicar)               | —        |
| Asignación de modelo a institución       | A S O     | A             | —                     | —                         | —                          | —        |
| Periodos académicos                      | A S O E   | A             | A                     | —                         | A (abrir, cerrar, reabrir) | —        |
| Cierre del periodo por institución       | A S O     | O (solicitar) | —                     | —                         | A                          | A        |
| Ampliar plazo de una institución         | —         | —             | A                     | —                         | —                          | —        |
| Usuarios y permisos                      | A         | A             | A                     | A («Desactivar»)          | —                          | —        |
| Bitácora                                 | A         | —             | —                     | —                         | —                          | —        |
| Ayuda y soporte                          | A S O E   | —             | —                     | —                         | —                          | —        |

**Notas**

- La aplicación no borra registros de forma definitiva. Una baja es un cambio de estado y queda registrada.
- El Operador IES solo puede asignar un modelo a su institución si la Secretaría le ha delegado esa configuración. No hay una pantalla para otorgar la delegación. Sin ella, verá los botones «Asignar a una institución», «Nueva asignación» y «Crear plantilla», pero no podrá completar la acción.
- El Estudiante ve «Estudiantes» e «Instituciones» en el menú, pero esas opciones muestran un error. No funciona actualmente.
