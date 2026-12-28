# 4. Quién decide y qué queda registrado

Las decisiones importantes las toma la Secretaría, y cada una deja un registro que no se puede editar.

```mermaid
flowchart LR
  subgraph pide["Lo propone o registra"]
    p1["Institución:<br/>solicita cerrar la ficha o el periodo"]
    p2["Institución:<br/>pide una excepción de promoción"]
    p3["Institución:<br/>envía el plan de condonación"]
    p4["Institución o estudiante:<br/>sube evidencias"]
    p5["Plan de condonación<br/>completado"]
  end
  subgraph decide["Lo decide la Secretaría"]
    d1{{"Administrador"}}
    d2{{"Administrador<br/>o supervisor"}}
  end
  bit[("Bitácora<br/>quién, qué, cuándo,<br/>valor anterior y nuevo")]

  p1 --> d1
  p2 --> d1
  p5 -->|"certificar la condonación"| d1
  p3 --> d2
  p4 --> d2
  d1 --> bit
  d2 --> bit
```

**La bitácora guarda** altas y cambios de instituciones, cuentas, beneficiarios, notas, planes y promociones, y las descargas de evidencias y reportes. La base de datos rechaza editar o borrar sus registros. Solo el administrador la consulta.

**La bitácora no guarda** los inicios de sesión ni las consultas en pantalla. Los intentos fallidos quedan solo en los registros técnicos del servidor.

**Punto por revisar:** un mismo administrador puede pedir y aprobar una excepción de promoción. También puede subir una evidencia y aceptarla.
