# Contrato de integración de bienestar y proyecto de vida (HU-12) para el frontend

Para el equipo de frontend (módulo `follow-ups`). Describe la API de HU-12 tal como está en la rama `feature/hu-12-wellbeing-life-project` del backend y los cambios que necesita el formulario actual.

Revisado en el frontend: `develop` local en el commit `2e52a6d`, archivos `app/modules/follow-ups/{constants/followUp.ts, types/followUp.types.ts, schemas/followUpSchema.ts, services/followUpService.ts, components/FollowUpModal.tsx, components/FollowUpSections.tsx}`. No se revisaron otras ramas; este documento no afirma compatibilidad con ellas.

## Autenticación

Igual que el resto de la API: `Authorization: Bearer <jwt>` y, en `POST` y `PATCH`, la cabecera `X-CSRF-Token`. Base: `/api/v1`.

| Permiso            | Roles                   | Uso                  |
| ------------------ | ----------------------- | -------------------- |
| `wellbeing:view`   | `IES_OPERATOR`, `ADMIN` | Consultar            |
| `wellbeing:record` | `IES_OPERATOR`          | Registrar y corregir |

`/auth/me` devuelve `permissions`: usar estos dos para mostrar u ocultar la pestaña y los botones. El `SUPERVISOR` y el `STUDENT` reciben `403`.

## Antes de registrar: la ficha

Los indicadores se guardan en la ficha de seguimiento del beneficiario en el periodo (HU-08):

1. `GET /beneficiaries/:beneficiaryId/tracking-records/:periodId` → `id` de la ficha (`404` si no existe).
2. Si no existe, `POST /tracking-records` `{ beneficiaryId, periodId }` la crea. Necesita un modelo de calificación asignado: sin él responde `409`, y tampoco se puede registrar bienestar.

No hace falta registrar notas para registrar bienestar.

## Catálogo y claves

| Formulario actual             | API: `dimension` | API: `indicator`   |
| ----------------------------- | ---------------- | ------------------ |
| `wellbeing.physicalHealth`    | `WELLBEING`      | `PHYSICAL_HEALTH`  |
| `wellbeing.emotionalSocial`   | `WELLBEING`      | `EMOTIONAL_SOCIAL` |
| `lifeProject.goalsMotivation` | `LIFE_PROJECT`   | `GOALS_MOTIVATION` |
| `lifeProject.futurePlan`      | `LIFE_PROJECT`   | `ACTION_PLAN`      |

## Escalas

- `scale: "LEVEL"` con `value`: `"LOW"`, `"MEDIUM"` o `"HIGH"` (mostrar Bajo, Medio, Alto).
- `scale: "NUMERIC"` con `value`: entero `1` a `5` (número JSON, no texto).

Quién elige la escala está pendiente de producto (`decisions.md`, D-3): por ahora la envía el cliente con cada valor.

## Endpoints

### Registrar

`POST /tracking-records/:trackingRecordId/wellbeing-indicators`

```json
{
  "dimension": "WELLBEING",
  "indicator": "PHYSICAL_HEALTH",
  "scale": "LEVEL",
  "value": "MEDIUM",
  "notes": "Duerme mejor desde que cambió de horario."
}
```

`notes` es opcional; para no enviar observación, omitirla o mandar `null` (no `""`). Responde `201`, cabecera `Location` y el indicador:

```json
{
  "id": "2f0c…",
  "iesId": "bdv-uninorte",
  "trackingRecordId": "7a1d…",
  "beneficiaryId": "b-123",
  "periodId": "p-2027-1",
  "dimension": "WELLBEING",
  "indicator": "PHYSICAL_HEALTH",
  "scale": "LEVEL",
  "value": "MEDIUM",
  "notes": "Duerme mejor desde que cambió de horario.",
  "registeredById": "u-9",
  "updatedById": "u-9",
  "createdAt": "2027-03-04T15:20:00.000Z",
  "updatedAt": "2027-03-04T15:20:00.000Z"
}
```

Un segundo `POST` del mismo indicador en la misma ficha y ciclo responde `409`: usar `PATCH`.

### Corregir

`PATCH /tracking-records/:trackingRecordId/wellbeing-indicators/:indicatorId`

```json
{
  "scale": "NUMERIC",
  "value": 4,
  "reason": "WRONG_SCALE"
}
```

- `scale` y `value` van juntos.
- `{ "notes": "…" }` cambia la observación y `{ "notes": null }` la borra.
- `reason` es opcional y es un código: `DATA_ENTRY_ERROR`, `WRONG_SCALE`, `UPDATED_ASSESSMENT` u `OTHER`. No admite texto libre (`400`), porque la bitácora no se puede limpiar de datos de salud. Mostrarlo como una lista de opciones.
- No se puede cambiar `dimension` ni `indicator` (`400`).
- Responde `200` con el indicador.

### Consultar la ficha

`GET /tracking-records/:trackingRecordId/wellbeing-indicators?page=1&limit=20` → `{ data, meta }`, ordenado por dimensión (`WELLBEING` primero) e indicador.

`GET /tracking-records/:trackingRecordId/wellbeing-indicators/:indicatorId` → un indicador.

### Historial

`GET /beneficiaries/:beneficiaryId/wellbeing-indicators`

Filtros opcionales: `periodId`, `dimension`, `indicator`, `from` y `to` (`YYYY-MM-DD`, hora de Colombia; `from` no puede ser posterior a `to`), más `page` y `limit` (máximo 100). Más reciente primero.

```json
{
  "data": [
    {
      "id": "2f0c…",
      "periodId": "p-2027-1",
      "indicator": "PHYSICAL_HEALTH",
      "scale": "LEVEL",
      "value": "MEDIUM",
      "…": "…"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 7,
    "totalPages": 1,
    "hasNext": false,
    "hasPrev": false
  }
}
```

Las gráficas se arman en el frontend con estos datos.

## Sin información

Un indicador sin valor **no se envía**: la API no acepta `"none"`, `null` ni `""` como valor. En la lectura, un indicador ausente es «Sin información»; no es cero ni bajo.

## Errores

| Código | Cuándo                                                                                                                                                                         |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `400`  | Campo desconocido, indicador de otra dimensión, valor fuera de la escala, decimal, número como texto, observación vacía, de más de 1000 caracteres o con caracteres de control |
| `401`  | Sin sesión o sesión cerrada                                                                                                                                                    |
| `403`  | El rol no tiene el permiso                                                                                                                                                     |
| `404`  | Ficha, indicador o beneficiario inexistente o de otra IES                                                                                                                      |
| `409`  | Ficha que no está `OPEN` ni `CORRECTION_PENDING`, periodo cerrado, indicador ya registrado, o fila antigua sin escala                                                          |

El cuerpo de error es el estándar de la API (`message`).

## Filas antiguas

Puede haber indicadores registrados antes de HU-12, con `scale: null` y nombres fuera del catálogo (por ejemplo `motivation`). Mostrarlos como históricos, sin escala y sin botón de corregir (`PATCH` responde `409`).

## Cambios que necesita el frontend

1. **Escala:** `RATING_OPTIONS` usa niveles de riesgo (`minimal`, `low`, `moderate`, `high`, `none`). Hay que cambiarlos por `LOW`/`MEDIUM`/`HIGH` o por `1`–`5`. Un valor de bienestar no es un nivel de riesgo.
2. **«Sin información»:** quitarlo de las opciones enviables; si el operador no valora, no se envía el indicador.
3. **Un indicador por petición:** `FollowUpPayload.wellbeing` y `lifeProject` no tienen endpoint. Cada indicador es un `POST` (primera vez) o un `PATCH` (si ya existe) sobre la ficha.
4. **Claves:** usar la tabla del catálogo (`futurePlan` → `ACTION_PLAN`).
5. **Observación:** enviar `null` u omitirla en lugar de `""`. El límite de 1000 caracteres ya coincide.
6. **Nivel de la dimensión:** consultar el riesgo calculado por el servidor en `GET /beneficiaries/:beneficiaryId/risk-assessments/:periodId`. La actualización es asíncrona.
7. **Permisos:** mostrar la pestaña con `wellbeing:view` y los controles de edición con `wellbeing:record`.
8. **Ficha cerrada:** con `409`, mostrar los valores en solo lectura.

## Limitaciones actuales

- Cada ficha admite una lectura por indicador y ciclo. Sin configuración hay un solo ciclo. Los ciclos se cuentan por meses calendario desde el mes inicial del periodo en Bogotá. Riesgo usa la lectura del ciclo más reciente de cada indicador. GET /tracking-records/:trackingRecordId/wellbeing-frequency devuelve { months, cycle }. PATCH en la misma ruta requiere permiso IES_CONFIGURE y { months, reason }, con meses enteros de 1 a 12. La primera medición bloquea la configuración. Con frecuencia configurada, fuera del periodo cycle es null y registrar responde 409.
- Cuatro indicadores; separar en seis aspectos está pendiente (D-1).
- No hay endpoint de configuración de la escala (D-3).
