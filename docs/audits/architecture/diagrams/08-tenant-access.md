# Acceso a datos por universidad. Actual

```mermaid
flowchart TB
  u[Usuario con alcance] --> s[Servicio comprueba el alcance]
  s --> k{Operación}
  k -->|Escritura| t[Transacción de la universidad]
  t --> sc[Esquema leído de public.ies y validado]
  sc --> ies[(ies_x)]
  k -->|Listado o reporte| v[Vistas public.v_*]
  v --> ies
  v --> ies2[(ies_y)]
  w[Vigilante cada 10 s] -->|borra y recrea: ARCH-001 y 002| v
```
