# El worker (procesos en segundo plano)

Verificado el 28/12/2026 contra el commit `19eee9a`, leyendo el código.

El worker es un proceso aparte de la API que ejecuta las tareas en segundo plano: recalcula riesgos, genera reportes y envía alertas. Es una aplicación de NestJS sin servidor HTTP: la API solo responde peticiones y el worker solo atiende colas.

## Tecnologías

| Pieza                                             | Uso                                                 |
| ------------------------------------------------- | --------------------------------------------------- |
| NestJS 12 (`createApplicationContext`)            | Arranca los módulos sin abrir un puerto HTTP        |
| BullMQ                                            | Colas, prioridades, reintentos y tareas repetitivas |
| Redis `redis-security` (cliente `redis`, con AOF) | Guarda las colas; nunca borra claves al llenarse    |
| PostgreSQL y Prisma                               | Guarda qué está pendiente: es la fuente de verdad   |
| SMTP (`MailService`)                              | Correos de reportes y avisos                        |

## La idea central

**PostgreSQL recuerda el trabajo; Redis decide cuándo y en qué orden se hace.**

```mermaid
flowchart LR
  api["API"] -->|"guarda lo pendiente"| db[("PostgreSQL")]
  api -->|"encola reportes"| q[["Colas BullMQ<br/>redis-security"]]
  trg["Triggers de cada ies_*"] -->|"risk_jobs"| db
  q --> w["Proceso worker"]
  w -->|"lee y actualiza"| db
  w -->|"re-encola lo pendiente"| q
  w --> vol[("report_data")]
  w --> smtp["SMTP"]
```

- La petición del usuario espera a la cola 500 ms como máximo. Si Redis no responde, no falla: el trabajo queda en PostgreSQL y el worker lo recoge después.
- Sin `REDIS_SECURITY_URL`, la API arranca y no encola nada; el worker no arranca.
- Cada trabajo lleva un identificador: si ya está en la cola, no se duplica.
- Los trabajos terminados o fallidos se borran de Redis. El resultado queda en PostgreSQL y en los logs.

## Colas

| Cola         | Tareas a la vez | Contiene                                                                |
| ------------ | --------------- | ----------------------------------------------------------------------- |
| `background` | 2               | Riesgo, alertas, fichas y mantenimiento de reportes                     |
| `reports`    | 1               | Generación de reportes: tarda minutos y arma el libro entero en memoria |

Las claves usan el prefijo `bdv:`.

## Tareas

El número de prioridad más bajo se atiende primero dentro de su cola.

| Tarea                 | Disparo          | Cola         | Prioridad | Intentos | Qué hace                                            |
| --------------------- | ---------------- | ------------ | --------- | -------- | --------------------------------------------------- |
| `alert-notices`       | cada 1 min       | `background` | 1         | 1        | Envía los avisos de alertas pendientes de cada IES  |
| `risk-dispatch`       | cada 5 s         | `background` | 2         | 1        | Pasa los riesgos pendientes de la base a la cola    |
| `risk-evaluation`     | por cada riesgo  | `background` | 3         | 5        | Recalcula el riesgo de un becario en un periodo     |
| `report-maintenance`  | cada 1 min       | `background` | 4         | 1        | Limpia archivos y recupera reportes pendientes      |
| `alert-detection`     | cada 15 min      | `background` | 5         | 3        | Detecta faltantes y recuerda autorreportes          |
| `tracking-generation` | cada 5 min       | `background` | 6         | 1        | Crea las fichas que falten en los periodos abiertos |
| `report-generation`   | al pedir reporte | `reports`    | 1         | 3        | Genera el archivo y avisa por correo                |

Las tareas repetitivas con un solo intento se reintentan solas en su siguiente ejecución. La espera entre reintentos empieza en 60 s y se duplica.

La fuente de estos valores es [`background-jobs.ts`](../../app/src/config/background-jobs.ts).

## Cómo funciona cada proceso

### Riesgo

1. Los triggers de PostgreSQL anotan en `public.risk_jobs` lo que hay que recalcular, en la misma transacción del cambio.
2. `risk-dispatch` toma hasta 25 pendientes y los encola, con la `revision` como identificador.
3. `risk-evaluation` llama a `RiskEngine`.
4. Cada fallo se cuenta en `risk_jobs`. Al quinto, el trabajo queda marcado como fallido hasta que se vuelva a encolar.

Código: [`risk-worker.service.ts`](../../app/src/modules/risk/services/risk-worker.service.ts).

### Reportes

1. La API crea la fila en `public.report_exports` y encola `report-generation`.
2. El worker reclama el reporte con un _lease_ (una reserva temporal) de 15 minutos.
3. Genera el archivo en el volumen `report_data` y envía por correo el enlace a la pantalla del frontend.
4. Si falla por algo pasajero, se reintenta, hasta 3 intentos.
5. Si el usuario perdió el acceso o el reporte supera las 100.000 filas, falla sin reintentar.

`report-maintenance` además:

- borra los archivos vencidos (24 horas) y, cada hora, los huérfanos;
- marca como fallidos los reportes abandonados sin intentos disponibles, y avisa a su dueño;
- vuelve a encolar los pendientes que Redis no conozca.

Código: [`report-export-worker.service.ts`](../../app/src/modules/reports/services/report-export-worker.service.ts).

### Alertas

- `alert-detection` recorre los periodos `OPEN` (máximo 100) de cada IES.
- `alert-notices` envía los avisos pendientes de cada IES.
- El error de una IES se registra y no detiene a las demás. Por eso no activa los reintentos de la cola: esa IES se revisa en la siguiente ejecución.

Código: [`alert-sweep.service.ts`](../../app/src/modules/notifications/alert-sweep.service.ts).

### Fichas de seguimiento

- `tracking-generation` recorre los periodos `OPEN` que aún reciben notas y crea, en lotes de 200, las fichas que falten de cada IES. Los periodos reabiertos no entran.
- El error de una IES se registra y no detiene a las demás; se reintenta en la siguiente ejecución.

Código: [`tracking-sweep.service.ts`](../../app/src/modules/academic-tracking/services/tracking-sweep.service.ts).

## Arranque, apagado y caídas

- [`worker.ts`](../../app/src/worker.ts) carga [`worker.module.ts`](../../app/src/worker/worker.module.ts), y [`worker.service.ts`](../../app/src/worker/processors/background-worker.service.ts) crea un consumidor por cola.
- Las tareas repetitivas se programan en cada conexión con Redis, así que vuelven aunque Redis regrese vacío.
- Al apagarse (`SIGTERM`), espera a que terminen las tareas en curso; los demás trabajos siguen en la cola. En producción Docker le da 1 minuto.
- Si un worker muere a mitad de una tarea, BullMQ libera su bloqueo a los 60 s sin renovación.

## Cómo ejecutarlo

Con Docker, el servicio `worker` arranca junto con el resto:

```sh
docker compose up --build --watch
docker compose logs -f worker
```

El depurador escucha en `127.0.0.1:9230`.

Fuera de Docker, desde `app/`:

```sh
npm run start:worker
```

Necesita en `.env` `DATABASE_URL` y `REDIS_SECURITY_URL`, y las variables `SMTP_*` para que salgan los correos.

En producción usa la misma imagen que la API con el comando `node dist/worker` ([`deploy/compose/docker-compose.prod.yml`](../../deploy/compose/docker-compose.prod.yml)). No recibe las llaves de sesión ni tiene chequeo HTTP de salud.

## Cómo añadir una tarea

1. Declara su nombre en `JobName` y su política (cola, prioridad, intentos y espera) en `JOB_POLICIES`, en [`background-jobs.ts`](../../app/src/config/background-jobs.ts).
2. Si se repite, añádela a `JOB_SCHEDULES`.
3. Añade su manejador en [`worker.service.ts`](../../app/src/worker/processors/background-worker.service.ts) e importa su módulo en [`worker.module.ts`](../../app/src/worker/worker.module.ts).
4. Si la pide la API, encólala con el puerto [`JobQueue`](../../app/src/common/ports/job-queue.ts).

Reglas que debe cumplir ([`ai/instructions/AGENTS.md`](../../ai/instructions/AGENTS.md#9-procesos-en-segundo-plano-y-redis)):

- Lo pendiente se guarda primero en PostgreSQL y la cola se puede reconstruir.
- Repetir la tarea no produce efectos dobles.
- Un fallo que no se arregla reintentando lanza `PermanentJobError`.
- No se usa `setInterval` en la API.

## Pruebas

- [`worker.e2e-spec.ts`](../../app/test/e2e/infrastructure/worker.e2e-spec.ts): los procesadores viven en el worker y no en la API.
- [`worker.integration-spec.ts`](../../app/test/integration/infrastructure/worker.integration-spec.ts): prioridades, reintentos, apagado y caídas de Redis (necesita Docker).
