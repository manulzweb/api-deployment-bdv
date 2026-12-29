# fix/tenant-views

- El migrador de IES ya no rehace las vistas consolidadas en cada pasada: solo si migró algo o falta una IES en ellas, y desiste a los 3 s si están ocupadas (ARCH-001, F-DB-004).
- Una IES que migra o que falla al migrar sale de las vistas sin afectar a las demás (ARCH-002, F-DB-005). Migración nueva: `ies.schema_unavailable_since`.
- Cerrar un periodo responde `409` si faltan datos de alguna IES, en lugar de contar 0 fichas pendientes. Lo mismo al editar el calendario del periodo y al cambiar la política de riesgo.
- Los `GET` avisan de los datos que faltan con la cabecera `X-Incomplete-Ies` y los reportes, en su encabezado. **El frontend debe leer esa cabecera y mostrar el aviso.**
