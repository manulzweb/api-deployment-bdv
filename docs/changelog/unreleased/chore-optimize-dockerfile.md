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
