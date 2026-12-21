# feature/mvp-pendientes

## Corregido

- No se puede renombrar ni quitar una ventana de autorreporte que ya tiene respuestas; antes eso permitía responder dos veces.
- La escala de calificación admite máximos de hasta 100 (por ejemplo 0–100 con 60 para aprobar); antes el límite era 10.
- La tendencia del riesgo se compara con el corte o periodo anterior, no con el último recálculo.
- Las alertas de un periodo anterior se cierran cuando el riesgo baja o cuando un periodo posterior genera otra.
- Un modelo de calificación ya no acepta reglas de riesgo con indicadores desconocidos, que el motor ignoraba.
- La no promoción de un estudiante actualiza su riesgo y abre una alerta, aunque el periodo ya esté cerrado.
- Un autorreporte «en alerta» abre la alerta al enviarse, también en modo ponderado.
- Una alerta cerrada por una persona se reabre si el nivel sube o aparece un motivo crítico nuevo.
- Los trabajos de recálculo que fallan esperan cada vez más y se detienen al quinto intento.
- Las reglas de riesgo de ejemplo usan la nota normalizada y sirven en cualquier escala.
- El recálculo manual responde 409 si el estado del beneficiario no tiene seguimiento.

## Añadido

- `GET /alerts`: alertas, abiertas por defecto.
- `POST /alerts/:id/close`: cierra una alerta documentando la acción.
- `GET /alerts/:id/history`: historial de cambios de una alerta.
- `GET` y `POST /alerts/:id/actions`, `PATCH /alerts/:id/actions/:actionId`: plan de seguimiento con responsable y vencimiento.
- `GET /alert-actions`: tablero de acciones abiertas o vencidas.
- `GET /dashboard/students`: estudiantes activos con su semáforo de riesgo general y por dimensión.
- `GET /beneficiaries/:beneficiaryId/risk-explanations`: por qué un estudiante está en su nivel.
- Alertas por corte sin registrar al vencer la fecha límite y por autorreporte sin diligenciar.
- Correo a operadores y administradores al abrir una alerta, y recordatorios de autorreporte a estudiantes.
- Guía del volumen de archivos en `docs/guides/almacenamiento-archivos.md`.

## Cambiado

- La semilla de desarrollo simula un año de uso con 450 beneficiarios; cárgala en una base nueva.
- `NODE_HEAP_MB` pasa a 1024 en `.env.example` y en Compose; con 512 MB la API se quedaba sin memoria al compilar. Copia el valor a tu `.env`.
- Las evidencias se guardan en una carpeta por estudiante dentro de la de su IES (`NIT/documento/archivo`). Las rutas anteriores siguen válidas.
- El proceso automático de riesgo ya no evalúa a beneficiarios fuera de `ACTIVE`, `DEFERRED` y `SUSPENDED`.
- La semilla registra sexo y horas del plan, y escribe en español la modalidad y las notas de revisión.
- Los reportes son los de `develop` (BDV-020); `schema.prisma` declara `attempts` y `available_at` de `report_exports`.

- El reporte de riesgo muestra los cortes en una fila, y el consolidado de cumplimiento añade la nota normalizada y la fecha de cada autorreporte.

## Migraciones

- `20261221180000_risk_job_retries` y `20261221190000_alert_followup` / `alert_action_views`. Las alertas existentes quedan marcadas como notificadas y se cierran las abiertas duplicadas.
