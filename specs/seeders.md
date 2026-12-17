# Especificación del seed de Beca de tu Vida

Estado: ✅ implementado. Es la única fuente de cómo se puebla la base; `database.md` y `architecture.md` remiten aquí.

## 1. Ejecución

El seed corre solo en el arranque de `docker compose up`, y solo con `NODE_ENV` igual a `development` o `test` (`prisma/seed.ts` lo comprueba también con `npm run seed`). Se excluye todo lo demás porque los datos son ficticios y todos los usuarios comparten una contraseña.

Orden de los pasos:

1. `prisma/seeds/01-public.sql`: filas compartidas (IES, periodos, modelos de calificación, reglas). Va primero porque el paso 2 crea un esquema por cada IES de `public.ies`.
2. `prisma/seed.ts`: usuarios de todos los roles y esquemas de IES. Solo corre si `SEED_PASSWORD` tiene 8 caracteres o más; si no, el arranque lo avisa, sigue, y solo migra los esquemas (`scripts/migrate-tenants.ts`).
3. `prisma/seeds/02-tenant.sql`: filas de los esquemas de las IES simuladas y de demostración (`ies_sim_*`, `ies_demo_*`: beneficiarios, seguimiento, alertas, tareas). Una IES real nunca recibe beneficiarios falsos. Va al final porque necesita los esquemas y los usuarios; sin usuarios solo inserta beneficiarios.

Un error en cualquier paso detiene el arranque: si `GET /health` responde `200`, todos terminaron.

## 2. Datos mínimos

Para probar cada rol y cada estado sin crear datos a mano, el seed deja al menos:

- 1 usuario `ADMIN`.
- 1 usuario `SUPERVISOR`.
- 2 IES: una `ACTIVE` y una `DRAFT`.
- 2 usuarios `IES_OPERATOR`, uno por IES.
- 2 usuarios `STUDENT` de la IES activa, con su `studentId`.
- 1 periodo académico `OPEN` y 1 `SCHEDULED`.

## 3. Reglas

- Solo inserta lo que falta, con identificadores fijos o claves de negocio (correo, NIT, código de periodo): así reiniciar no duplica filas ni pisa datos que un desarrollador cambió a mano.
- Las contraseñas se crean con el cifrado de better-auth y salen de `SEED_PASSWORD`; nunca se escriben en el código, porque quedarían en el historial de git.
- Cambiar `SEED_PASSWORD` no cambia la contraseña de los usuarios que ya existen, porque el seed no actualiza filas.
- Corregir el seed tampoco corrige las filas ya cargadas. Actualízalas con un `UPDATE` limitado a los identificadores `sim-*`, en los esquemas `ies_sim_*` **y** `ies_demo_*`: el paso 3 llena los dos. Recrear el volumen sirve igual, pero borra toda la base local.
- Los datos son coherentes con `01-public.sql`: el nivel de riesgo sale de `risk_rules`, un seguimiento cerrado queda en `PASSED` o `FAILED`, su modelo es el asignado a la IES y las ventanas de autorreporte son las del periodo.
- Las reglas de la base fijan el orden: un seguimiento se inserta abierto, recibe sus cortes de uno en uno, se cierra, y al final se cierran sus periodos. Los seguimientos cerrados que no quedan en `PASSED` llevan observaciones.
- `test/seeds.integration-spec.ts` ejecuta los `.sql` contra un PostgreSQL real.
- Todo `iesId` y `studentId` apunta a un registro existente, y los datos respetan las restricciones de la base.
- El seed no escribe en `audit_logs`: la bitácora registra acciones de personas, y un trigger impide borrar las filas falsas.

## 4. Autorreportes (HU-14)

- `01-public.sql` pone una escala de **DEMOSTRACIÓN** (0 a 4, Q17 inversa) solo en las opciones con `score` nulo, así que nunca pisa una escala aprobada. También crea la versión `sim-form-2` (las 26 preguntas con su copia de textos, opciones y puntajes, y bandas de demostración); `sim-form-1` queda como versión antigua.
- `02-tenant.sql` guarda los autorreportes de los periodos cerrados en el formato antiguo (JSON) y los del periodo abierto (`sim-period-2026-2`) con una fila por respuesta en `sim-form-2`, con respuestas sintéticas y la tendencia calculada como la API, con los puntajes de la copia de `sim-form-2`. Solo pone tendencia a sus reportes `sim-track-…` que no la tienen: volver a ejecutarlo no cambia tendencias guardadas.
- La escala y las bandas de demostración no son las oficiales: están pendientes de aprobación (`docs/hu-14-autorreportes-estudiantes.md`, sección 12).
