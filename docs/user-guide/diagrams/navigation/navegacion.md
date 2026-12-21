# Mapa de navegación

La opción que aparece en cada caso depende del rol. A = Administrador, S = Supervisor, O = Operador IES, E = Estudiante.

```mermaid
flowchart LR
  L[Iniciar sesión] --> H[Inicio - A S O E]
  L --> RC[Recuperar contraseña]
  L --> AY[Ayuda]
  H --> ES[Estudiantes - A S O]
  H --> BE[Beneficiarios - A S O]
  BE --> FI[Ficha del estudiante]
  BE --> XL[Cargar Excel - A O]
  BE --> RG[Registrar beneficiario - A O]
  H --> PC[Plan de condonación: listado - A S O E]
  PC -.-> DP[Detalle y nuevo plan: NO FUNCIONA]
  H --> IN[Instituciones - A S O]
  IN --> PR[Programas]
  IN --> MO[Modelo de calificación de la institución]
  H --> PL[Plantilla de modelo - A S O E]
  H --> PE[Periodos académicos - A S O E]
  H --> US[Usuarios y permisos - A]
  H --> BI[Bitácora - A]
```

El rol Estudiante también ve **Estudiantes** e **Instituciones** en el menú, pero no funcionan actualmente. El Operador IES entra directamente a su institución al pulsar **Instituciones**.

## Barra superior

- Buscador (**Ctrl + K**).
- **Notificaciones**: solicitudes de cierre (para quien las aprueba) y próximos vencimientos.
- Menú de cuenta: **Apariencia**, **Ayuda y soporte**, **Cerrar sesión**.

**Ctrl + B** contrae el menú lateral.
