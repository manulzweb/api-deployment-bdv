# feature/hu-12-wellbeing-life-project

- HU-12, bienestar y proyecto de vida: módulo `wellbeing` registrado en `AppModule`. Detalle en `specs/features/wellbeing/`.
- Migración tenant `20261218120000_wellbeing_scale`: `wellbeing_indicators` gana `scale` (`LEVEL` o `NUMERIC`), `registered_by_id` y `updated_by_id`, y CHECK de valor por escala, de catálogo por dimensión y de observaciones. Las filas anteriores se conservan con `scale` nula.
- Rutas `GET`/`POST /tracking-records/:trackingRecordId/wellbeing-indicators`, `GET`/`PATCH /tracking-records/:trackingRecordId/wellbeing-indicators/:indicatorId` y `GET /beneficiaries/:beneficiaryId/wellbeing-indicators` (historial con filtros y paginación).
- Permisos nuevos `wellbeing:view` (`IES_OPERATOR`, `ADMIN`) y `wellbeing:record` (`IES_OPERATOR`); `reports:view` no da acceso a bienestar.
- Escrituras con el periodo y su configuración de la IES bloqueados (`FOR SHARE`) antes de la ficha (`FOR UPDATE`): un cierre global o institucional y una escritura de bienestar se serializan. Ficha `OPEN` o `CORRECTION_PENDING` y periodo sin cerrar; sin aplicar el plazo de notas. Bitácora en la misma transacción y sin observaciones.
- El motivo de una corrección es un código (`DATA_ENTRY_ERROR`, `WRONG_SCALE`, `UPDATED_ASSESSMENT`, `OTHER`), no texto libre.
- Listas con página y total del mismo snapshot (`REPEATABLE READ`).
- Evento `wellbeing.indicator.changed` tras el commit para el motor de riesgo (BDV-010), con `updatedAt`; aún no tiene consumidor. Es una señal: el consumidor debe consultar el valor vigente; `updatedAt` es una referencia, no garantiza el orden.
- La aprobación del cierre por IES (HU-05) bloquea la fila del periodo antes de leerlo: ya no puede confirmarse un valor de bienestar después del cierre, aunque la IES no tuviera configuración del periodo.
- `AcademicTrackingModule` exporta `TrackingContextService`.
- Seed de desarrollo: las fichas nuevas reciben `GOALS_MOTIVATION` en `LIFE_PROJECT` con escala `LEVEL`.
- Pendiente del Product Owner: seis aspectos o cuatro indicadores, periodicidad, configuración de la escala, acceso del supervisor, observación obligatoria y bienestar sin modelo de calificación, filas antiguas y códigos de motivo (`specs/features/wellbeing/decisions.md`).
