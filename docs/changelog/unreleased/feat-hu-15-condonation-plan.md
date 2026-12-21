# feat/hu-15-condonation-plan

- HU-15, plan de condonación (BDV-015), módulo `condonation-plans` sobre las tablas que ya existían en el esquema de cada IES:
  - Rutas: `GET /condonation-plans/activity-catalog`, `POST`/`GET /condonation-plans`, `GET`/`PATCH /condonation-plans/:id`, `GET /:id/versions`, `POST /:id/submit`, `/:id/review`, `/:id/activities`, `/:id/submit-report` y `/:id/evaluate`. Contrato en `docs/openapi.json`.
  - Flujo F9 en orden, con versiones inmutables por envío (el número sube tras un rechazo), observaciones obligatorias al rechazar, paso automático a `IN_PROGRESS` con la primera ejecución y semáforo al evaluar.
  - Reglas: `endDate > startDate`, «Otra» exige descripción, intensidad total = suma de horas comprometidas, sin solapamiento con planes activos del beneficiario (con bloqueo consultivo por beneficiario).
  - El detalle trae el consolidado de horas y el conteo de evidencias por estado, solo lectura. La carga y revisión de evidencias queda para HU-16.
  - Base de datos: columna `traffic_light` (`GREEN`, `YELLOW`, `RED`) con un `CHECK` que la ata al resultado (`20261218163551_condonation_plan_traffic_light`). Aplicar con `node scripts/migrate-tenants.ts` (desde `app/`), que también reconstruye `public.v_condonation_plans`.
  - Seed de desarrollo: catálogo Semilleros, Fundaciones, Voluntariado, Monitorías, Servicio social y Otra.
  - Permisos: `IES_OPERATOR` recibe `plan:activities:record` (F9 paso 6).
  - Especificación en `specs/features/condonation-plans/`. Pruebas unitarias, e2e (`app/test/condonation-plans.e2e-spec.ts`) y de integración (`app/test/condonation-plans.integration-spec.ts`).
- CI: la imagen de producción corre `apk upgrade --no-cache` en la etapa `runtime` para traer el `busybox` corregido (CVE-2026-124747, HIGH) que `node:22-alpine` todavía no incluye; sin esto falla el job Trivy Image.
