# Procesamiento asíncrono. Actual

```mermaid
flowchart LR
  tr[Triggers SQL] --> rj[(risk_jobs)]
  api[API] --> re[(report_exports)]
  api -->|aviso opcional| q[(Redis: colas)]
  rj --> disp[Planificador cada 5 s]
  disp --> q
  q --> w[Worker]
  w -->|revisión y SKIP LOCKED| rj
  w -->|arriendo de 15 min| re
  w --> f[(Archivo de reporte)]
  w --> m[Correo]
```
