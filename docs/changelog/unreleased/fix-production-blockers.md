# fix/production-blockers

## Corregido

- Promoción: un estudiante con estado académico `FAILED` nunca queda elegible, aunque cumpla todas las reglas configuradas. Las evaluaciones ya guardadas no cambian hasta que se vuelva a evaluar (#52).
- Riesgo: guardar una política reactiva los cálculos que habían agotado sus intentos; antes se contaban, pero seguían detenidos (#94).
- Planes de condonación: anular un plan sin permiso rechaza la promesa en lugar de lanzar el error de forma síncrona. La respuesta HTTP no cambia (`403`).
- Promoción masiva: se cancelaba con unos 300 estudiantes por IES al superar el límite de 5 segundos. Ahora se revisa a todos antes de escribir y se guarda en grupos de 25; la evaluación, en grupos de 100.
- Cierre de periodo: cerrar el periodo o aprobar el cierre de una IES responde `409` si quedan fichas sin cerrar de estudiantes activos. Antes esos estudiantes terminaban como no promovidos.
- Promoción masiva: quien no tiene la ficha cerrada queda fuera y se cuenta en el campo nuevo `skippedPendingTrackingCount`.

## Añadido

- `deploy/`: Compose de producción, generación de claves, copia y restauración de la base y las evidencias, y guía de instalación.
- Autorreportes: `POST /self-report-forms` acepta `scoring`, con el puntaje de las opciones y las bandas de tendencia. Sin una escala completa, los estudiantes no pueden enviar el autorreporte. El campo es opcional, así que el frontend actual no se rompe. Faltan los valores oficiales del programa (#53).
- Sesiones: cada usuario ve sus sesiones abiertas (`GET /auth/sessions`), cierra una (`POST /auth/sessions/:id/revoke`) o todas las demás (`POST /auth/logout-others`).
- Captcha para el login y la recuperación de contraseña, con el plugin de better-auth. Queda desactivado en el código por ahora: no cambia nada para el frontend.
- `node dist/create-admin.js` crea el primer administrador de una instalación nueva. El uso está en `deploy/README.md`.

## Segundo plano

- Riesgo, reportes y alertas salen de la API a un proceso propio (`npm run start:worker`, servicio `worker` en Compose) con BullMQ sobre Redis: cola, reintentos, tareas programadas y prioridades. No cambian las rutas ni la estructura de la base de datos.
- Un reporte entra a la cola al pedirlo, sin esperar la revisión de cada 5 segundos.
- Si Redis no responde, la petición se acepta igual y el worker la encuentra en PostgreSQL al recuperarse.

## Pruebas

- Se corrigen las seis pruebas de integración que fallaban: tipos de parámetros SQL, una asignación de modelo por programa que tenía prioridad, la causa del estado al limpiar, un reloj distinto entre Redis y el equipo, y la imagen de producción, que ahora se construye con el CLI de Docker porque necesita BuildKit.

## Cambiado

- Responsabilidad única: `BeneficiariesService`, la ejecución y evaluación de promociones, el contexto y los cortes de seguimiento, y el dashboard se dividen en clases con una sola tarea. No cambian la API, la base de datos ni las reglas de negocio.
