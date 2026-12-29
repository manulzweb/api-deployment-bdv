# Comunicación entre dominios. Actual

```mermaid
flowchart LR
  cal[Calendario y cierre] -->|periodo abierto| seg[Seguimiento]
  cal -->|periodo cerrado| pro[Promoción]
  cfg[Modelos de calificación] --> seg
  est[Estudiantes] -->|alta y cambio de estado| seg
  seg --> pro
  pro -->|semestre y graduación| est
  bie[Bienestar y autorreportes] -->|triggers SQL| rie[Riesgo y alertas]
  seg -->|triggers SQL| rie
  pro -->|plan de mejora| rie
  con[Condonación y evidencias] -->|escribe estado| est
```
