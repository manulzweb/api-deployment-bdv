# 5. Recorrido de los datos personales

Qué datos entran, dónde quedan, quién los ve y cuándo salen o se borran.

```mermaid
flowchart LR
  aut["PENDIENTE<br/>Autorización del titular<br/>y anonimización"]:::pend

  subgraph entra["Entran"]
    e1["Identificación y contacto<br/>(institución)"]
    e2["Notas y bienestar<br/>(institución)"]
    e3["Autorreportes<br/>(estudiante)"]
    e4["Evidencias en archivo<br/>(institución o estudiante)"]
  end
  subgraph guarda["Se guardan"]
    g1[("Datos separados<br/>por institución")]
    g2[("Archivos privados")]
  end
  subgraph ven["Los ven"]
    v1["Administrador: todo el programa"]
    v2["Supervisor: todo el programa,<br/>sin el detalle de bienestar"]
    v3["Operador: solo su institución"]
    v4["Estudiante: solo lo suyo"]
  end
  subgraph sale["Salen"]
    s1["Reporte en Excel<br/>se borra al descargarlo o a las 24 horas"]
    s2["Correos: nombre<br/>y tipo de alerta"]
  end
  ret["PENDIENTE<br/>Plazo de conservación<br/>y supresión"]:::pend

  aut -.-> entra
  e1 --> g1
  e2 --> g1
  e3 --> g1
  e4 --> g2
  guarda --> ven
  g1 --> sale
  guarda -.-> ret

  classDef pend stroke-dasharray: 6 4,stroke-width:2px
```

**Datos que se guardan de cada beneficiario:** nombre, documento, correo, teléfono, sexo, colegio de origen, programa, notas, indicadores de bienestar y proyecto de vida, autorreportes, nivel de riesgo y evidencias. Fuera del espacio de cada institución quedan la cuenta (nombre y correo), un índice con el número de documento y la bitácora.

**Pendiente, y necesita una decisión de la entidad:**

| Tema          | Estado hoy                                                                               |
| ------------- | ---------------------------------------------------------------------------------------- |
| Autorización  | El sistema no pide ni guarda la autorización para tratar los datos.                      |
| Anonimización | Las estadísticas no tienen una regla de anonimización.                                   |
| Conservación  | No hay un plazo definido. Los datos de un beneficiario no se borran desde la plataforma. |
| Menores       | No hay un tratamiento distinto si el beneficiario es menor de edad.                      |

Este documento describe el sistema. No es un concepto jurídico ni certifica el cumplimiento de la Ley 1581 de 2012.
