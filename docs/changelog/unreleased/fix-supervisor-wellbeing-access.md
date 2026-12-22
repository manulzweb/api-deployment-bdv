# fix/supervisor-wellbeing-access

- El supervisor ya no recibe valores de indicadores de bienestar ni de proyecto de vida por `GET /beneficiaries/:beneficiaryId/risk-explanations`: para esas dos dimensiones la respuesta conserva `level` y `score`, pero omite `indicators` (ahora opcional en el esquema; el contrato OpenAPI se regenera). `ADMIN` y `IES_OPERATOR` de la IES del estudiante siguen viendo todo; fuera de su IES siguen recibiendo 404.
- Las consultas de seguimiento (`GET /tracking-records`, `/tracking-records/:id` y `/beneficiaries/:beneficiaryId/tracking-records/:periodId`) devuelven `observations` y `recommendations` en `null` al supervisor. No cambian los códigos de respuesta.
- La regla está en un solo lugar, `common/guards/wellbeing-access.ts` (`canViewWellbeingDetail`), y se aplica en los mappers.
- Sin cambio: los reportes de riesgo y el dashboard solo contienen niveles por dimensión, y los autorreportes ya ocultan las respuestas al supervisor. Cierra F-034 (decisión D-4, WB-T011).
