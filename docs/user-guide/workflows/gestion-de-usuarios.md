# Gestión de usuarios del personal

**Quién inicia:** Administrador, en **Usuarios y permisos**.

## Crear una cuenta

1. Pulse **Nuevo usuario**.
2. Complete correo, nombre y rol (Administrador, Supervisor u Operador IES).
3. Para un Operador IES, elija la **Institución asignada**.
4. Guarde. La persona recibe un enlace para definir su contraseña.

## Editar, desactivar o activar

- **Editar**: cambia nombre o rol, con un motivo. El correo no se puede cambiar.
- **Desactivar** / **Activar**: requieren un motivo. Desactivar cierra las sesiones de la persona.
- No puede desactivarse a sí mismo ni cambiar su propio rol.

Las cuentas de Estudiante no se administran aquí.

```mermaid
flowchart LR
  subgraph Administrador
    A[Nuevo usuario]
    D[Desactivar con motivo]
    R[Activar con motivo]
  end
  subgraph Aplicación
    B[Cuenta creada y enlace enviado]
    C[Activo]
    I[Inactivo]
  end
  subgraph Usuario
    P[Define su contraseña] --> L[Ingresa]
  end
  A --> B --> P
  B --> C
  C --> D --> I
  I --> R --> C
```
