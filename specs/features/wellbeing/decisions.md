# Decisiones de bienestar y proyecto de vida (HU-12)

Decisiones técnicas tomadas y decisiones funcionales pendientes. Las pendientes tienen una opción provisional implementada, la más restrictiva que no inventa reglas; cambiarla no exige migrar datos salvo donde se indica.

## Pendientes de producto

### D-1. Seis aspectos o cuatro indicadores

La HU nombra seis aspectos; el diseño (F7, §8.1) y el formulario del frontend usan cuatro indicadores. **Provisional:** los cuatro del diseño (`PHYSICAL_HEALTH`, `EMOTIONAL_SOCIAL`, `GOALS_MOTIVATION`, `ACTION_PLAN`). Pasar a seis exige ampliar el catálogo en el código y en el CHECK `wellbeing_indicators_catalog_check` (migración nueva) y decidir qué pasa con los valores ya registrados de los indicadores agrupados.

### D-2. Periodicidad y varias evaluaciones por periodo

Cada ficha admite una lectura por indicador y ciclo. Sin configuración hay un solo ciclo. Los ciclos se cuentan por meses calendario desde el mes inicial del periodo en Bogotá. Riesgo usa la lectura del ciclo más reciente de cada indicador.

### D-3. Alcance de la configuración de la escala

«Escala configurable» no dice quién la configura (plataforma, IES o programa), ni si puede cambiar a mitad de periodo. **Provisional:** el operador envía la escala con cada valor y esta queda guardada con él. No hay endpoints de configuración ni escala por defecto. Cuando se decida, se añade la configuración y se valida contra ella; el historial no cambia porque cada valor lleva su escala.

### D-4. Quién ve las observaciones

El §12 pide acceso restringido a los datos de bienestar. **Confirmada con el diseño funcional:** ven bienestar el `IES_OPERATOR` (su IES) y el `ADMIN` («Revisión», §11). El `SUPERVISOR` no los ve, aunque revisa riesgo; tampoco el `STUDENT`. El supervisor sí ve el nivel y el puntaje de riesgo por dimensión (incluidos bienestar y proyecto de vida) y las alertas, pero no los valores de los indicadores ni las observaciones: `risk-explanations` omite `indicators` en esas dos dimensiones y el seguimiento devuelve `observations` y `recommendations` en `null`. La regla vive en `common/guards/wellbeing-access.ts`.

### D-5. Observación obligatoria

El diseño dice «una observación» sin indicar si es obligatoria. **Provisional:** opcional.

### D-6. Bienestar sin modelo de calificación

Los indicadores cuelgan de la ficha de HU-08, que exige un modelo de calificación publicado y asignado (`409` sin él). Por eso no se registra bienestar a un beneficiario sin modelo, y el operador abre la ficha sin tener que poner notas. **Provisional:** se respeta la dependencia. Separar bienestar de la ficha académica exige una decisión de producto y un cambio de modelo.

### D-7. Corrección de filas anteriores a HU-12

Las filas sin escala (por ejemplo, `motivation` en `WELLBEING`, que por el diseño sería `LIFE_PROJECT`) se leen pero no se corrigen (`409`), para no reclasificar historia en silencio. Si producto quiere migrarlas, debe dar la correspondencia y la escala de cada una.

### D-8. Códigos del motivo de corrección

El diseño pide motivo en los cambios sensibles, pero no define una lista. Un texto libre en la bitácora (de solo inserción) podría guardar datos de salud que después no se pueden borrar. **Provisional:** código opcional `DATA_ENTRY_ERROR`, `WRONG_SCALE`, `UPDATED_ASSESSMENT` u `OTHER`. Producto debe aprobar la lista y decidir si el motivo es obligatorio.

## Resuelto con autorización

### D-9. Cierre institucional cuando la IES no tiene configuración del periodo

La escritura de bienestar bloquea con `FOR SHARE` el periodo y la fila de `period_ies_configs` de la IES. Si esa fila aún no existía, no había nada que bloquear. Un cierre institucional tiene dos pasos que se confirman por separado:

1. `requestClosure` crea la fila.
2. `approveClosure` la marca como cerrada.

Si los dos ocurrían mientras duraba una escritura de bienestar, la escritura podía confirmarse después del cierre.

**Aplicado (opción A, autorizada para HU-05):** `PeriodIesService.approveClosure` bloquea la fila del periodo (`AcademicPeriodDao.lockForClosure`, `SELECT … FOR NO KEY UPDATE`) dentro de su transacción, antes de leer el periodo y la configuración.

- Choca con el `FOR SHARE` de las escrituras de bienestar: la aprobación espera a las escrituras en curso, y las que empiezan durante la aprobación esperan y luego responden `409`.
- No choca con `FOR KEY SHARE`: las claves foráneas hacia el periodo y las escrituras de notas (HU-08) siguen sin esperar.
- Orden de bloqueos: periodo y después configuración, el mismo de bienestar; ningún cierre bloquea fichas. Sin interbloqueos.
- Coste: dos aprobaciones de IES distintas en el mismo periodo se serializan durante su transacción (milisegundos).
- Reglas, respuestas y bitácora de HU-05 sin cambios.
- Se descartó la opción B (crear la configuración al abrir el periodo): datos nuevos para todas las IES.

Pruebas: «IES closure without a configuration … (D-9)» y «… while the real approval holds the period …» en `wellbeing.integration-spec.ts`, y «locks the period before reading it when approving a closure» en `periods.spec.ts`. La prueba D-9 falla sin el bloqueo.

## Decisiones técnicas

- **Módulo propio** `src/modules/wellbeing/` que reutiliza `TrackingContextService` (alcance, bloqueo de la ficha, estado editable y cierre global del periodo). `AcademicTrackingModule` lo exporta: es el único cambio en HU-08. No se crea otro sistema de seguimiento.
- **Sin plazo de notas:** no se usa `canWriteGrades`, porque mezcla el plazo de notas con el cierre. El cierre global se comprueba antes; el de la IES, en el trigger.
- **Escala por fila** en lugar de una tabla de versiones de configuración: es lo más simple que conserva la lectura histórica.
- **Responsables en columnas** (`registered_by_id`, `updated_by_id`) para listar sin leer la bitácora. La bitácora guarda el detalle de cada cambio.
- **Permisos nuevos** en lugar de `reports:view` o `tracking-record:*`: bienestar es más sensible que la ficha académica.
- **Evento de dominio** en lugar de un puerto nuevo de riesgo: el recálculo de riesgo ya se programa mediante un disparador en PostgreSQL. El evento es una señal: el consumidor debe consultar el valor vigente, porque el orden de entrega no está garantizado. `updatedAt` es una referencia, no una garantía de orden (ver `spec.md`, «Riesgo»).
- **Bloqueo del periodo con `FOR SHARE`** antes de la ficha: serializa las escrituras con los cierres sin serializar las escrituras entre sí ni bloquear la tabla. No se modifican migraciones aplicadas: el bloqueo vive en el DAO de bienestar.
- **Paginación en `REPEATABLE READ`** de solo lectura: `data` y `meta.total` salen del mismo snapshot; una transacción de solo lectura no sufre fallos de serialización en PostgreSQL. Solo en este módulo.
- **Rutas anidadas en la ficha** para leer y corregir un indicador: la IES se resuelve desde la ficha, sin recorrer los esquemas.
- **Seed de desarrollo:** las fichas nuevas reciben `GOALS_MOTIVATION` en `LIFE_PROJECT` con escala `LEVEL`. Las filas que ya escribió el seed anterior se conservan (`ON CONFLICT DO NOTHING`).

## Observación del entorno

En las pruebas de integración, `pg` avisa «Calling client.query() when the client is already executing a query». La traza apunta al intérprete de consultas de Prisma con `@prisma/adapter-pg` dentro de una transacción, no al código del módulo. Queda anotado; no se corrige aquí.
