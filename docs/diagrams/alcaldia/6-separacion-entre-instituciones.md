# 6. Separación entre instituciones

Por qué una institución no puede ver los datos de otra.

```mermaid
flowchart TB
  oa(["Operador de la institución A"]) --> per
  ob(["Operador de la institución B"]) --> per
  se(["Secretaría"]) --> per

  per{"La plataforma comprueba<br/>quién es y qué institución le corresponde"}

  subgraph base["Base de datos"]
    a[("Espacio de<br/>la institución A")]
    b[("Espacio de<br/>la institución B")]
    c[("Espacio común<br/>cuentas, periodos, reglas y bitácora")]
  end

  per -->|"operador A"| a
  per -->|"operador B"| b
  per -->|"Secretaría: consulta ambas"| a
  per -->|"Secretaría: consulta ambas"| b
  per --> c
  per -.->|"pide datos de otra institución"| no["No encontrado"]
```

- Cada institución tiene su propio espacio dentro de la base de datos.
- La institución de un operador sale de su cuenta, no de lo que escriba en la pantalla.
- Si alguien pide datos ajenos, la respuesta es "no encontrado". Así tampoco se revela que existen.
- **Límite:** la comprobación la hace la aplicación. La base de datos no la repite por su cuenta, porque la plataforma usa una sola cuenta para todos los espacios.
