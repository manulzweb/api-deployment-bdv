# feature/tenant-migrator-listen

- `tenant-migrator` crea el esquema de una IES nueva en cuanto se registra (`LISTEN/NOTIFY`); la revisión periódica pasa de 10 s a 60 s como respaldo.
- La API no usa una IES hasta que su esquema tiene todas las migraciones. Migración nueva: `ies.schema_provisioned_at`.
- Un migrador antiguo no toca esquemas migrados por una versión más nueva, y `update.sh` lo detiene antes de actualizar.
- Una migración interrumpida se vuelve a aplicar sola; una que falló con error sigue necesitando a una persona.
- Registros en JSON y healthcheck del contenedor.
