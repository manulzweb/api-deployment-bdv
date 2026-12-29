# feature/tenant-migrator-listen

- `tenant-migrator` crea el esquema de una IES nueva en cuanto se registra (`LISTEN/NOTIFY`); la revisión periódica pasa de 10 s a 60 s como respaldo.
- La API no usa una IES hasta que su esquema tiene todas las migraciones. Migración nueva: `ies.schema_provisioned_at`.
- Un migrador antiguo no toca esquemas migrados por una versión más nueva, y `update.sh` lo detiene antes de actualizar.
- Una migración interrumpida se vuelve a aplicar sola; una que falló con error sigue necesitando a una persona.
- Registros en JSON y healthcheck del contenedor.

- El vigilante de IES vuelve a escuchar en cuanto pierde su conexión, y dice cuándo espera a otro migrador.
- Una migración por IES interrumpida que escribe filas ya no se repite sola: falla y la decide una persona.
- El worker registra los errores de la cola (una línea por minuto) y tiene healthcheck en producción.
- Copias de seguridad: una que falla no detiene la otra, `BACKUP_ALERT_COMMAND` avisa, `check.sh` detecta copias atrasadas y `verify-backup.sh` ensaya la restauración.

- Evaluar la promoción mientras el cierre la evalúa en segundo plano (o dos veces a la vez) respondía 500; ahora las ejecuciones se turnan.

- La promoción masiva deja fuera a quien tiene una excepción pendiente y lo cuenta en `skippedPendingExceptionCount`.
- No se puede cerrar un periodo con estudiantes activos sin ficha, salvo los registrados después de la fecha límite y los periodos reabiertos.
