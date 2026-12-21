# Plan de bienestar y proyecto de vida (HU-12)

## Capas

- `wellbeing.controller.ts`: HTTP, permisos (`wellbeing:view`, `wellbeing:record`) y OpenAPI.
- `wellbeing.service.ts`: alcance, bloqueo de la ficha, reglas de escritura, bitácora y evento.
- `dao/wellbeing-indicator.dao.ts` (clase abstracta) y `dao/prisma-wellbeing-indicator.dao.ts`: acceso al esquema de la IES.
- `rules/wellbeing-catalog.ts`: catálogo, escalas y validaciones puras.
- `schemas/`: entrada estricta, consultas y respuesta; `dto/`: tipos `z.infer`.
- `mapper/wellbeing-indicator.mapper.ts`: entidad → respuesta (`NUMERIC` como entero).

## Flujo de una escritura

1. `TrackingContextService.getAccessibleBundle`: la ficha existe y está en el alcance (`404` si no).
2. `assertPeriodNotGloballyClosed` (`409`).
3. Transacción en el esquema de la IES: periodo y configuración de la IES `FOR SHARE` (`409` si están cerrados) y después `lockEditableBundle` (`FOR UPDATE`, `OPEN` o `CORRECTION_PENDING`). `approveClosure` bloquea el periodo en el mismo orden.
4. Lectura del indicador bajo el bloqueo; insert o update; el trigger revalida el cierre del periodo y de la ficha.
5. Bitácora en la misma transacción.
6. Tras el commit, `wellbeing.indicator.changed`.

## Integración con otros módulos

- HU-08: se exporta `TrackingContextService`. No cambia ninguna ruta ni contrato de HU-08.
- Matriz de permisos en `src/common/enums/index.ts`.
- Seed de desarrollo `prisma/seeds/02-tenant.sql`: catálogo nuevo para las fichas que crea.
- Riesgo (BDV-010): solo el evento; sin consumidor.
