# Seguimiento individual

> **No funciona actualmente.** El formulario se abre, pero no guarda la información.

**Quién ve el formulario:** Administrador y Operador IES, con el botón **Nuevo seguimiento individual**.

Tiene las pestañas **Académico**, **Bienestar**, **Proyecto de vida** y **Resumen**. Al intentar guardar aparece: «El registro de seguimientos aún no está disponible: el backend no define su endpoint.» (es un mensaje técnico: significa que la función aún no está disponible).

No registre información importante en este formulario: se perderá.

```mermaid
flowchart LR
  subgraph Personal[Administrador u Operador IES]
    A[Nuevo seguimiento individual] --> B[Completar pestañas] --> C[Guardar]
  end
  subgraph Aplicación
    X[NO FUNCIONA: no se guarda]
  end
  C -.-> X
```
