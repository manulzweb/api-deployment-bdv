# 2. Casos de uso por rol

Qué puede hacer cada persona.

```mermaid
flowchart LR
  adm(["Administrador<br/>(Secretaría)"])
  sup(["Supervisor<br/>(Secretaría)"])
  ope(["Operador<br/>(institución)"])
  est(["Estudiante"])

  subgraph sis["Plataforma Beca de tu Vida"]
    c1("Configurar instituciones,<br/>periodos y reglas")
    c2("Administrar cuentas<br/>y consultar la bitácora")
    c3("Cerrar periodos y aprobar<br/>excepciones de promoción")
    c4("Certificar la condonación")
    c5("Aprobar y evaluar<br/>planes de condonación")
    c6("Consultar riesgo<br/>y descargar reportes")
    c7("Registrar beneficiarios<br/>y ejecutar la promoción")
    c8("Registrar notas<br/>y bienestar")
    c9("Crear y enviar<br/>planes de condonación")
    c10("Registrar actividades<br/>y subir evidencias")
    c11("Responder<br/>autorreportes")
  end

  adm --- c1
  adm --- c2
  adm --- c3
  adm --- c4
  adm --- c5
  adm --- c6
  adm --- c7
  sup --- c5
  sup --- c6
  ope --- c6
  ope --- c7
  ope --- c8
  ope --- c9
  ope --- c10
  est --- c10
  est --- c11
```

- El operador solo trabaja con su institución, y el estudiante solo con su propia información.
- El supervisor ve el nivel de riesgo, pero no los valores ni las observaciones de bienestar.
- El administrador también puede subir evidencias.
- La lista exacta de permisos está en [roles y permisos](../../../security/roles-permissions.md).
