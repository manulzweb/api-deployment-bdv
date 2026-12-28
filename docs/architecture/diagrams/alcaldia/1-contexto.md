# 1. Contexto del sistema

Quién usa la plataforma y con qué se conecta.

```mermaid
flowchart LR
  subgraph sec["Secretaría Distrital de Educación"]
    adm(["Administrador"])
    sup(["Supervisor"])
  end
  subgraph ies["Instituciones de educación superior"]
    ope(["Operador de la institución"])
  end
  est(["Estudiante beneficiario"])

  web["Sitio web<br/>pantallas que ve cada persona"]
  sis["Plataforma Beca de tu Vida<br/>reglas, permisos y cálculos"]
  datos[("Base de datos<br/>y archivos privados")]
  correo["Servicio de correo"]

  adm --> web
  sup --> web
  ope --> web
  est --> web
  web -->|"conexión segura"| sis
  sis --> datos
  sis -->|"avisos y enlaces"| correo
```

- Todas las personas entran por el mismo sitio web. Lo que ven depende de su rol.
- El único servicio externo que usa la plataforma es el correo. No comparte datos con sistemas de las instituciones ni de otras entidades.
- El sitio web está en otro repositorio; aquí se documenta la plataforma que lo atiende.
