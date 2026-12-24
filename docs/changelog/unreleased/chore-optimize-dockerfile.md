# chore/optimize-dockerfile

## Cambiado

- La imagen de producción pesa 588 MB en lugar de 940 MB. La etapa `runtime` ya no lleva el CLI de Prisma ni `vite`, que npm conservaba con `--omit=dev` como pares opcionales; `node_modules` pasa de 522 MB a 264 MB.
- La imagen `node:22-alpine` queda fijada por digest. El repositorio no tiene Dependabot ni Renovate, así que un parche nuevo de Node exige cambiar el digest a mano (el procedimiento está en `docs/infrastructure/deployment.md`).
- `npm ci` usa un montaje de caché de BuildKit y omite la auditoría y los avisos de financiación. No se midió el efecto del caché al cambiar el `package-lock.json`.
- `NODE_HEAP_MB` baja de 1024 a 768 en `.env.example` y en Compose, para que el montón de Node no iguale el límite de memoria del contenedor (1G) y Docker no lo mate sin aviso.
- El servicio `api` de Compose arranca con `init: true`.
- `.dockerignore` excluye también `report-files/`.

## Añadido

- La imagen de producción define un `HEALTHCHECK` sobre `GET /health`. Es una comprobación de vida: no consulta PostgreSQL ni Redis, así que una caída de la base no reinicia una API sana.

## Verificación

- La imagen nueva arrancó contra una base PostgreSQL y dos Redis reales (proyecto de Compose aparte): `/health` y `/health/ready` responden 200, el `HEALTHCHECK` pasa a `healthy`, el login del supervisor y `POST /auth/refresh` funcionan y ocho rutas autenticadas devuelven 200 con los datos de demostración.
- No se probó la generación de un reporte de punta a punta ni el envío de correo en la imagen nueva; solo se comprobó que el binario nativo de `@css-inline` carga.

## Documentación

### Eliminado

- El manual de usuario (`docs/user-guide/`, 290 archivos y 52 MB de capturas y PDF) y su sección del `README.md`. Sigue en el historial de Git.
- Los 136 casos de uso de `docs/use-cases/`, sus 8 diagramas PlantUML y los tres informes de cobertura y trazabilidad de `docs/audit/`: repetían lo que ya dicen `specs/`, `docs/features/` y las pruebas.
- Los 283 diagramas repartidos por la documentación, reemplazados por 20. Se conservan las tablas de dependencias entre módulos y de patrones, ahora en `docs/architecture/`. En la auditoría de seguridad se retiraron 17 diagramas; su texto no cambió.

### Cambiado

- `README.md` pasa de 1.383 a unas 110 líneas: descripción, arranque, estructura y un índice; el detalle vive en `docs/` y `specs/`.
- Los 70 hallazgos de la auditoría de seguridad de 22-12-2026 se agrupan en un archivo por severidad, con un ancla `#f-nnn` por hallazgo.
- `ai/AGENTS.md` se reescribe: resumen de comandos y lista de lo que nunca se hace, reglas de multi-IES, migraciones y rol sin DDL, estados con causa, Redis y procesos en segundo plano, hooks de Husky y entorno local. El flujo de Git remite a `CONTRIBUTING.md`.
- Se corrigen referencias que habían quedado viejas: Redis ya no es "sin uso", los estados del beneficiario son cuatro con causa y la recuperación de contraseña envía el correo en segundo plano. El límite de peticiones de `docs/architecture/overview.md` ahora dice 120 por minuto por cuenta y 100 por segundo por IP anónima.

### Añadido

- `docs/package.json` con `mermaid` (solo en `docs/`, no en la API) y `/docs/node_modules` en `.gitignore`.
- `npm run diagramas` (dentro de `docs/`): visor local que dibuja los diagramas Mermaid de `docs/` y valida su sintaxis.
- 20 diagramas en `docs/diagrams/`: 7 para la Alcaldía (`alcaldia/`) y 13 técnicos (`tecnico/`). Los de la Alcaldía marcan como pendiente lo que el sistema aún no tiene: autorización y anonimización de datos, plazo de conservación y copias de seguridad.

### Sin cambios

- `docs/security/` y `docs/audit/technical-debt.md` siguen describiendo el estado del 14-12-2026 (por ejemplo, el enlace de recuperación como abierto). Son fotos fechadas.
- El texto de `docs/features/` (64 archivos) no se redujo: falta compararlo con `specs/`. Solo perdió la sección "Diagramas".
