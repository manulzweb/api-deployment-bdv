# Exportaciones institucionales · BDV-020

El requisito F12 y los apartados 9.4 y 9.5 se aplican a las cuatro variantes de `POST /api/v1/report-exports`. El campo obligatorio `reportType` admite `GRADES` para notas y cortes, `RISK` para el último riesgo global por periodo, `CONDONATION_PLANS` para los planes y `COMPLIANCE` para consolidar seguimiento, autorreportes y el último plan por beneficiario y periodo.

Se pueden combinar `iesId`, `programId`, `periodId`, `cohortYear`, `sex` y `beneficiaryId`. El permiso `export` y la IES de la sesión restringen el alcance. El alta devuelve 201. Una segunda solicitud activa del mismo usuario devuelve 409.

## Comprobaciones

- El trabajador toma solicitudes con bloqueo en PostgreSQL, confirma el rol y procesa lotes de 500 filas. Continúa en otra hoja al alcanzar el límite de Excel.
- El XLSX conserva documentos como texto, fechas y porcentajes como valores numéricos, encabezado institucional con logo y filtros, responsable y numeración de páginas.
- Cada resultado listo se registra en la bitácora dentro de la misma transacción. Se intenta notificar por correo con enlace autenticado.
- El solicitante consulta su historial paginado con `GET /api/v1/report-exports`, el estado con `GET /api/v1/report-exports/:id` y el archivo con `GET /api/v1/report-exports/:id/file`. El acceso ajeno devuelve 404. La descarga fuera de las 24 horas o antes de completarse devuelve 409.
