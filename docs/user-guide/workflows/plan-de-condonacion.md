# Plan de condonación

> **Hoy solo se puede ver el listado.** Abrir o crear un plan no funciona actualmente. Por eso tampoco se puede enviar, corregir, aprobar, rechazar, registrar actividades, presentar informes ni evaluar el cierre.

## Lo que sí puede hacer

**Quién:** todos los roles (el Operador IES ve su institución y el Estudiante, sus planes).

1. Abra **Plan de condonación**.
2. Filtre por **Año**, **Periodo**, **Estado**, **Universidad**, **Programa** o **Estudiante** y pulse **Filtrar**. Use **Limpiar** para quitar los filtros.
3. Elija 10, 20 o 30 planes por página.

Para el rol Estudiante, la universidad aparece como «IES no disponible».

## Qué falla

- Al abrir un plan aparece: «La respuesta del plan de condonación no tiene el formato esperado.»
- Al guardar un plan nuevo aparece un aviso de error en inglés y no se guarda.

## Proceso previsto (no funciona actualmente)

El siguiente diagrama describe cómo está diseñado el trámite. **No puede usarlo hoy.** Los estados que ve en el listado son los de este diagrama.

```mermaid
flowchart LR
  subgraph OE[Operador IES o Estudiante - NO FUNCIONA]
    N[Nuevo plan] --> B[Borrador]
    G[Registrar actividad]
  end
  subgraph OP[Operador IES - NO FUNCIONA]
    S[Enviar a revisión]
    C[Corregir plan]
    I[Presentar informe]
  end
  subgraph AS[Administrador o Supervisor - NO FUNCIONA]
    R{Revisar}
    E{Evaluar cierre}
  end
  B --> S --> R
  R -- Aprobar --> AP[Aprobado]
  R -- Rechazar --> RE[Rechazado] --> C --> R
  AP --> G --> EJ[En ejecución] --> I --> IP[Informe presentado] --> E
  E --> CU[Cumplido]
  E --> PA[Parcial]
  E --> IN[Incumplido]
  classDef nofunciona stroke-dasharray:5 5
  class N,B,G,S,C,I,R,E,AP,RE,EJ,IP,CU,PA,IN nofunciona
```
