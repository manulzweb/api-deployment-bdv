# Instituciones y programas

**Quién inicia:** Administrador. El Supervisor y el Operador IES solo consultan.

## Institución

1. En **Instituciones**, pulse **Nueva institución**. Escriba nombre, NIT y, si quiere, datos de contacto. Queda en **Borrador**.
2. Publique y asigne un modelo de calificación (vea [plantillas](plantilla-de-modelo.md)). Con el primer modelo, una institución en Borrador pasa a **Activa**.
3. Use **Editar institución** o **Cambiar estado** (Activa, Borrador, Inactiva) cuando lo necesite. Para quedar Activa necesita un modelo publicado.

## Programa

1. Dentro de la institución, pulse **Nuevo programa**.
2. Escriba nombre, duración (1 a 20 semestres) y jornada (Diurno, Nocturno, Mixto o Virtual). No puede repetirse el mismo nombre con la misma jornada.
3. Use **Editar programa**, **Desactivar programa** o **Activar programa**. Al desactivar se conservan los becarios y las notas.

```mermaid
flowchart LR
  subgraph Administrador
    A[Nueva institución] --> B[Nuevo programa]
    M[Publica y asigna un modelo]
    S[Cambiar estado]
  end
  subgraph Institución
    BO[Borrador]
    AC[Activa]
    IN[Inactiva]
  end
  A --> BO
  BO --> M --> AC
  S --> IN
  AC --> S
  IN --> S
```
