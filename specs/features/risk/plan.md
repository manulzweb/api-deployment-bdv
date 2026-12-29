# Operación del motor de riesgo

## Componentes

- `RiskModule` enlaza el puerto `RiskEvaluator` con `RiskEngine`. El seguimiento académico evalúa los cambios dentro de su transacción. El motor relee las fuentes de la IES y serializa los cálculos por estudiante mediante un bloqueo transaccional de PostgreSQL.
- `collect-signals.ts` extrae las señales numéricas. `calculate-risk.ts` resuelve las reglas, calcula los niveles y compara la tendencia. `PrismaRiskDao` registra la serie en `risk_assessments` y sincroniza la alerta en la misma transacción. El historial excluye notas de entrevista, archivos y respuestas textuales.
- La migración de cada IES programa el recálculo de sus fichas, autorreportes, entrevistas y planes existentes en periodos abiertos. Los cambios posteriores de materias, inglés, bienestar, autorreportes, entrevistas, planes, actividades, ejecuciones y evidencias actualizan `public.risk_jobs` en la transacción de origen.
- Cada cinco segundos, `RiskWorker` reserva hasta 25 trabajos durante 60 segundos y los pasa a la cola de BullMQ, que los ejecuta y reintenta en el proceso `worker`. Cada combinación de IES, estudiante y periodo tiene una sola revisión pendiente. Una revisión nueva sobrevive a la confirmación de otra anterior. Si falla la transacción, el trabajo vuelve a estar disponible al expirar la reserva.
- Al cerrar el periodo globalmente o por IES se programa una evaluación final que incorpora cambios pendientes. Solo la revisión de cierre puede ejecutarse tras el cierre. No se reescribe el historial.
- `RiskPolicyModule` sirve al comando administrativo y a `RiskPolicyController`. `RiskController` delega las lecturas y el recálculo manual a `RiskService`, que resuelve la IES desde el índice de beneficiarios y comprueba el alcance con `ScopeService`.

## API de riesgo

Todas las rutas usan el prefijo `/api/v1` y requieren sesión. La [especificación OpenAPI](../../../docs/api/openapi.json) contiene los esquemas completos. Para `:scope` se usa `global` o el identificador de la IES.

| Método y ruta                                                               | Resultado                                                                      | Permiso           |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ----------------- |
| `GET /beneficiaries/:beneficiaryId/risk-assessments/:periodId`              | Último resultado por dimensión del periodo, incluido el general                | `reports:view`    |
| `GET /beneficiaries/:beneficiaryId/risk-assessments`                        | Historial paginado. Admite `periodId`, `dimension`, `page` y `limit`           | `reports:view`    |
| `POST /beneficiaries/:beneficiaryId/risk-assessments/:periodId/recalculate` | Riesgo actualizado del estudiante. Requiere un motivo                          | `students:manage` |
| `GET /risk-policies/:scope`                                                 | Bandas iniciales, política global y política local si existe                   | `ies:configure`   |
| `PATCH /risk-policies/:scope`                                               | Sustituye la política del alcance y devuelve la cantidad de recálculos en cola | `ies:configure`   |

El historial devuelve una fila por dimensión y evaluación, de más reciente a más antigua. Para seguir solo la evolución general, usar `?dimension=OVERALL&page=1&limit=20`. La consulta de un periodo que todavía no tiene cálculos responde 404. El recálculo sobre un periodo cerrado responde 409.

Para recalcular un estudiante se envía un cuerpo como el siguiente.

```json
{ "reason": "Verify corrected attendance" }
```

Para configurar la política por HTTP se envía el objeto completo bajo `policy`. El siguiente ejemplo usa la peor dimensión y hereda las bandas de menor precedencia. Para aplicar umbrales propios se puede sustituir el valor de `policy` por el contenido de [example.json](example.json).

```json
{
  "reason": "Use all four dimensions",
  "policy": {
    "mode": "WORST",
    "weights": {
      "ACADEMIC": 25,
      "WELLBEING": 25,
      "LIFE_PROJECT": 25,
      "CONDONATION": 25
    },
    "rules": []
  }
}
```

## Activación

Con la conexión del entorno de destino configurada, ejecutar desde `app/` y completar las dos migraciones antes de arrancar la nueva versión del servicio.

```sh
npm run build
npm run db:migrate
npm run db:migrate:tenants
npm run risk:policy -- show global
```

El comando `show` presenta las políticas almacenadas. Si falta la global, se muestra la configuración inicial. Una lista `rules` vacía conserva las reglas de menor precedencia de la [especificación](spec.md). El comando requiere acceso administrativo a la base de datos.

## Ejemplo de configuración

El archivo de ejemplo ilustra una política de prueba para una IES. Sustituye las tres bandas de nota normalizada y calcula el resultado general por promedio ponderado. Para modificar el valor predeterminado de todo el programa, usar `global` como alcance.

```sh
npm run risk:policy -- show <iesId>
npm run risk:policy -- apply <iesId> ../specs/features/risk/example.json "Pilot thresholds"
```

Sustituir `<iesId>` por el identificador real de la institución. `apply` reemplaza la política completa del alcance elegido, guarda el motivo y los valores anterior y nuevo en bitácora como operación del sistema y devuelve la cantidad de trabajos programados. Para revertir una modificación, volver a aplicar la política anterior con un motivo. La aplicación en ejecución consume la cola.

## Verificación operativa

La primera consulta permite ver la cola por periodo. Para revisar la segunda, usar una conexión autorizada y enlazar los parámetros de IES, beneficiario y periodo, en ese orden.

```sql
SELECT ies_id, period_id, count(*) AS pending
FROM public.risk_jobs
GROUP BY ies_id, period_id;

SELECT calculated_at, dimension, level, score, trend, applied_rules
FROM public.v_risk_assessments
WHERE ies_id = $1 AND beneficiary_id = $2 AND period_id = $3
ORDER BY calculated_at DESC, dimension;
```

Una vez procesados los trabajos, comprobar que el tablero coincide con el último resultado general. Los reintentos idénticos deben mantener la misma fecha. Para validar las migraciones con PostgreSQL y Docker, ejecutar `npm run test:integration -- academic-tracking`.
